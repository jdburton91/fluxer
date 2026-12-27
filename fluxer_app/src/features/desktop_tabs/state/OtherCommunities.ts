// SPDX-License-Identifier: AGPL-3.0-or-later

// Fork patch (jdburton91/fluxer): one community list for every signed-in account. Each account keeps
// its own view, connection and stores; this view only tells the shell what its communities look like
// and shows the other accounts' communities beside its own.

import {guildVoiceBadgeActivity} from '@app/features/app/hooks/useSidebarVoiceSummary';
import Initialization from '@app/features/app/state/Initialization';
import RuntimeConfig from '@app/features/app/state/RuntimeConfig';
import {
	desktopTabsFeatures,
	getDesktopTabsBridge,
	isDesktopTabsActive,
} from '@app/features/desktop_tabs/state/DesktopTabsMode';
import {loadIconImage} from '@app/features/desktop_tabs/state/TabDescriptors';
import type {Guild} from '@app/features/guild/models/Guild';
import GuildList from '@app/features/guild/state/GuildList';
import GuildReadState from '@app/features/guild/state/GuildReadState';
import {Logger} from '@app/features/platform/utils/AppLogger';
import Users from '@app/features/user/state/Users';
import * as AvatarUtils from '@app/features/user/utils/AvatarUtils';
import {
	DESKTOP_TABS_COMMUNITY_LIMITS,
	type DesktopTabsAccountCommunities,
	type DesktopTabsAPI,
	type DesktopTabsCommunity,
} from '@fluxer/desktop_ipc/src/DesktopTabsContract';
import type {I18n} from '@lingui/core';
import {msg} from '@lingui/core/macro';
import {compareStructural, makeAutoObservable, observable, observableRef, reaction, runInAction} from 'mobx';

const logger = new Logger('OtherCommunities');
// The fork's texts are not in the message catalogs, and a release build only fills in the values of a
// message that is. So this one has no value in it, and the account name is added to it.
const AS_DESCRIPTOR = msg({
	message: 'as',
	context: 'account',
	comment: 'Followed by the name of the signed-in account that writes a message or opens a community: "as Robin".',
});
const ICON_EDGE_PX = 96;
const REPORT_DELAY_MS = 250;
const ICON_RETRY_MS = 60_000;

export interface OtherCommunity extends DesktopTabsCommunity {
	readonly key: string;
	readonly account: DesktopTabsAccountCommunities;
	readonly accountName: string;
}

export function asAccount(i18n: I18n, accountName: string): string {
	return `${i18n._(AS_DESCRIPTOR)} ${accountName}`;
}

class OtherCommunities {
	private accounts: ReadonlyArray<DesktopTabsAccountCommunities> = [];

	constructor() {
		makeAutoObservable<this, 'accounts'>(this, {accounts: observableRef}, {autoBind: true});
	}

	private get listedAccounts(): ReadonlyArray<DesktopTabsAccountCommunities> {
		return isDesktopTabsActive() && desktopTabsFeatures.unifiedCommunities === true ? this.accounts : [];
	}

	get before(): ReadonlyArray<OtherCommunity> {
		return this.communitiesOf(this.listedAccounts.filter((account) => account.before));
	}

	get after(): ReadonlyArray<OtherCommunity> {
		return this.communitiesOf(this.listedAccounts.filter((account) => !account.before));
	}

	get listedKeys(): string {
		return [...this.before, ...this.after].map((community) => community.key).join();
	}

	// The account this view writes as, while communities of several accounts share the list.
	get writingAs(): string | null {
		const user = Users.currentUser;
		if (user == null || this.listedAccounts.length === 0) return null;
		const name = user.displayName;
		return this.listedAccounts.some((account) => account.displayName === name)
			? `${name} (${user.username}, ${RuntimeConfig.localInstanceDomain})`
			: name;
	}

	private communitiesOf(accounts: ReadonlyArray<DesktopTabsAccountCommunities>): ReadonlyArray<OtherCommunity> {
		const names = [Users.currentUser?.displayName, ...this.listedAccounts.map((account) => account.displayName)];
		return accounts.flatMap((account) => {
			const {railId, displayName, username} = account;
			const isShared = names.filter((name) => name === displayName).length > 1;
			const accountName = isShared ? `${displayName} (${username})` : displayName;
			return account.communities.map((community) => ({
				...community,
				key: `${railId}:${community.guildId}`,
				account,
				accountName,
			}));
		});
	}

	setAccounts(accounts: ReadonlyArray<DesktopTabsAccountCommunities>): void {
		this.accounts = accounts;
	}

	open(community: OtherCommunity): void {
		getDesktopTabsBridge()?.openAccountRoute(community.account.railId, `/channels/${community.guildId}`, false);
	}
}

const otherCommunities = new OtherCommunities();
export default otherCommunities;

const icons = observable.map<string, string>({}, {deep: false});
const requestedIcons = new Set<string>();
const iconRetries = observable.box(0);

function communityIcon(guild: Guild): Pick<DesktopTabsCommunity, 'iconDataUrl' | 'iconPending'> {
	const url = AvatarUtils.getGuildIconURL(guild, false, ICON_EDGE_PX);
	if (url === '') return {iconDataUrl: null, iconPending: false};
	iconRetries.get();
	if (!requestedIcons.has(url)) {
		requestedIcons.add(url);
		void loadIconImage(url, ICON_EDGE_PX).then((data) => {
			if (data === null) {
				setTimeout(() => {
					requestedIcons.delete(url);
					runInAction(() => iconRetries.set(iconRetries.get() + 1));
				}, ICON_RETRY_MS);
				return;
			}
			if (data.length > DESKTOP_TABS_COMMUNITY_LIMITS.iconDataUrlMaxLength) return;
			runInAction(() => icons.set(url, data));
		});
	}
	const iconDataUrl = icons.get(url) ?? null;
	return {iconDataUrl, iconPending: iconDataUrl === null};
}

function ownCommunities(): ReadonlyArray<DesktopTabsCommunity> | null {
	const guilds = GuildList.getOrganizedGuildList().flatMap((item) =>
		item.type === 'folder' ? item.guilds : [item.guild],
	);
	// Until the account has connected once, an empty list only means that nothing has loaded yet.
	if (guilds.length === 0 && !Initialization.hasCompletedInitialLoad) return null;
	return guilds.map((guild) => ({
		guildId: guild.id,
		name: guild.name,
		...communityIcon(guild),
		unread: GuildReadState.guildIsUnread(guild.id),
		mentions: GuildReadState.mentionCountForGuild(guild.id),
		voiceActivity: guildVoiceBadgeActivity(guild.id),
	}));
}

export function startOtherCommunities(bridge: DesktopTabsAPI): void {
	if (bridge.reportCommunities === undefined || bridge.getOtherCommunities === undefined || !isDesktopTabsActive()) {
		return;
	}
	let pushed = false;
	bridge.onOtherCommunities?.((accounts) => {
		pushed = true;
		otherCommunities.setAccounts(accounts);
	});
	void bridge.getOtherCommunities().then(
		(accounts) => {
			if (!pushed) otherCommunities.setAccounts(accounts);
		},
		(error: unknown) => logger.warn('Failed to read the communities of the other accounts', error),
	);
	reaction(
		ownCommunities,
		(communities) => {
			if (communities !== null) bridge.reportCommunities?.(communities);
		},
		{delay: REPORT_DELAY_MS, equals: compareStructural, fireImmediately: true},
	);
}
