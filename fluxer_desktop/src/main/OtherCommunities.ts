// SPDX-License-Identifier: AGPL-3.0-or-later

// Fork patch (jdburton91/fluxer): reads what an account view reports about its own communities, for
// the one community list every signed-in account shares.

import {
	DESKTOP_TABS_COMMUNITY_LIMITS,
	DESKTOP_TABS_VOICE_ACTIVITIES,
	type DesktopTabsCommunity,
	type DesktopTabsVoiceActivity,
} from '@fluxer/desktop_ipc/src/DesktopTabsContract';

const GUILD_ID_PATTERN = /^\d+$/u;
const ICON_DATA_URL_PATTERN = /^data:image\/(?:webp|png);base64,[A-Za-z0-9+/=]+$/u;
const VOICE_ACTIVITIES: ReadonlySet<unknown> = new Set(DESKTOP_TABS_VOICE_ACTIVITIES);

function isIconDataUrl(value: unknown): value is string {
	return (
		typeof value === 'string' &&
		value.length <= DESKTOP_TABS_COMMUNITY_LIMITS.iconDataUrlMaxLength &&
		ICON_DATA_URL_PATTERN.test(value)
	);
}

function readCommunity(value: unknown): DesktopTabsCommunity | null {
	if (typeof value !== 'object' || value === null) return null;
	const record = value as Record<string, unknown>;
	const {guildId, name, iconDataUrl, iconPending, unread, mentions, voiceActivity} = record;
	if (
		typeof guildId !== 'string' ||
		guildId.length > DESKTOP_TABS_COMMUNITY_LIMITS.idMaxLength ||
		!GUILD_ID_PATTERN.test(guildId) ||
		typeof name !== 'string' ||
		typeof unread !== 'boolean' ||
		typeof mentions !== 'number' ||
		!Number.isSafeInteger(mentions) ||
		mentions < 0
	) {
		return null;
	}
	return {
		guildId,
		name: name.slice(0, DESKTOP_TABS_COMMUNITY_LIMITS.nameMaxLength),
		iconDataUrl: isIconDataUrl(iconDataUrl) ? iconDataUrl : null,
		iconPending: iconPending === true,
		unread,
		mentions,
		voiceActivity: VOICE_ACTIVITIES.has(voiceActivity) ? (voiceActivity as DesktopTabsVoiceActivity) : null,
	};
}

// A view that has just loaded reports its communities before their icons, so the known ones stay.
export function keepKnownIcons(
	communities: ReadonlyArray<DesktopTabsCommunity>,
	previous: ReadonlyArray<DesktopTabsCommunity>,
): ReadonlyArray<DesktopTabsCommunity> {
	const known = new Map(previous.map((community) => [community.guildId, community.iconDataUrl]));
	return communities.map((community) =>
		community.iconPending && community.iconDataUrl === null
			? {...community, iconDataUrl: known.get(community.guildId) ?? null}
			: community,
	);
}

// Nothing reports for an account whose view is gone, so what was live there is no longer known.
export function withoutLiveState(
	communities: ReadonlyArray<DesktopTabsCommunity>,
): ReadonlyArray<DesktopTabsCommunity> {
	return communities.map((community) => ({...community, unread: false, mentions: 0, voiceActivity: null}));
}

export function readCommunities(value: unknown): ReadonlyArray<DesktopTabsCommunity> | null {
	if (!Array.isArray(value)) return null;
	const communities: Array<DesktopTabsCommunity> = [];
	const seen = new Set<string>();
	for (const item of value.slice(0, DESKTOP_TABS_COMMUNITY_LIMITS.communitiesMax)) {
		const community = readCommunity(item);
		if (community === null || seen.has(community.guildId)) continue;
		seen.add(community.guildId);
		communities.push(community);
	}
	return communities;
}
