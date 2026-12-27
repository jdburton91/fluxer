// SPDX-License-Identifier: AGPL-3.0-or-later

// Fork patch (jdburton91/fluxer): a community of another signed-in account, shown in this account's
// community list. It looks like the account's own ones; a click brings its account to the front.

import Accessibility from '@app/features/accessibility/state/Accessibility';
import styles from '@app/features/app/components/layout/GuildsLayout.module.css';
import {resolveGuildListIndicatorBarTarget} from '@app/features/app/components/layout/sidebar_nav/GuildListIndicator';
import {VoiceBadge} from '@app/features/app/components/layout/sidebar_nav/VoiceBadge';
import {useHover} from '@app/features/app/hooks/useHover';
import {useMergeRefs} from '@app/features/app/hooks/useMergeRefs';
import OtherCommunities, {asAccount, type OtherCommunity} from '@app/features/desktop_tabs/state/OtherCommunities';
import {GuildAcronym} from '@app/features/guild/components/GuildAcronym';
import {MENTION_COUNT_ARIA_DESCRIPTOR} from '@app/features/i18n/utils/CommonMessageDescriptors';
import {isKeyboardActivationKey} from '@app/features/input/utils/KeyboardUtils';
import {MentionBadgeAnimated} from '@app/features/ui/components/MentionBadge';
import FocusRing from '@app/features/ui/focus_ring/FocusRing';
import {AnimePresence, AnimeSpan, createAnimeFlxElement} from '@app/features/ui/motion/AnimeElement';
import {Tooltip} from '@app/features/ui/tooltip/Tooltip';
import {flxElementClassName} from '@app/lib/react';
import {msg} from '@lingui/core/macro';
import {useLingui} from '@lingui/react/macro';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useMemo, useRef} from 'react';

const OtherCommunityIcon = createAnimeFlxElement('flx-app-guild-list-item-icon');

const UNREAD_DESCRIPTOR = msg({
	message: 'unread',
	comment: 'Lowercase screen-reader fragment in the sidebar navigation guild list item.',
});

export const OtherCommunityItem = observer(({community}: {readonly community: OtherCommunity}) => {
	const {i18n} = useLingui();
	const [hoverRef, isHovering] = useHover();
	const itemRef = useRef<HTMLDivElement | null>(null);
	const iconRef = useRef<HTMLElement | null>(null);
	const mergedRef = useMergeRefs([hoverRef, itemRef]);
	const {name, iconDataUrl, mentions, unread, voiceActivity, account} = community;
	const accountLine = `${asAccount(i18n, community.accountName)} · ${account.host}`;
	const labelParts = [name, accountLine];
	if (mentions > 0) labelParts.push(i18n._(MENTION_COUNT_ARIA_DESCRIPTOR, {mentionCount: mentions}));
	else if (unread) labelParts.push(i18n._(UNREAD_DESCRIPTOR));
	const reducedMotion = Accessibility.useReducedMotion;
	const iconStyle = useMemo(
		() => (iconDataUrl === null ? {} : {backgroundImage: `url(${iconDataUrl})`}),
		[iconDataUrl],
	);
	const iconTarget = useMemo(() => ({borderRadius: isHovering ? '30%' : '50%'}), [isHovering]);
	const open = () => OtherCommunities.open(community);
	const handleKeyDown = (event: React.KeyboardEvent) => {
		if (!isKeyboardActivationKey(event.key)) return;
		event.preventDefault();
		open();
	};
	return (
		<Tooltip
			position="right"
			maxWidth="xl"
			size="large"
			text={() => (
				<div className={styles.guildTooltipContainer} data-flx="app.sidebar-nav.other-community-item.tooltip-content">
					<span className={styles.guildTooltipName} data-flx="app.sidebar-nav.other-community-item.tooltip-name">
						{name}
					</span>
					<span className={styles.guildTooltipMessage} data-flx="app.sidebar-nav.other-community-item.tooltip-account">
						{accountLine}
					</span>
				</div>
			)}
			data-flx="app.sidebar-nav.other-community-item.tooltip"
		>
			<FocusRing
				focusTarget={itemRef}
				ringTarget={iconRef}
				offset={-2}
				data-flx="app.sidebar-nav.other-community-item.focus-ring"
			>
				<div
					ref={mergedRef}
					className={clsx(styles.guildListItem, styles.guildListReorderTarget)}
					role="button"
					tabIndex={0}
					aria-label={labelParts.join(', ')}
					data-guild-list-focus-item="true"
					onClick={open}
					onKeyDown={handleKeyDown}
					data-flx="app.sidebar-nav.other-community-item.open"
				>
					<AnimePresence data-flx="app.sidebar-nav.other-community-item.anime-presence">
						{(unread || isHovering) && (
							<flx-app-guild-list-item-indicator
								className={flxElementClassName(styles.guildIndicator)}
								data-flx="app.sidebar-nav.other-community-item.guild-indicator"
							>
								<AnimeSpan
									className={styles.guildIndicatorBar}
									from={false}
									to={resolveGuildListIndicatorBarTarget({isSelected: false, showHoverState: isHovering})}
									leave={{opacity: reducedMotion ? 1 : 0}}
									tween={{duration: reducedMotion ? 0 : 0.2, ease: [0.25, 0.1, 0.25, 1]}}
									data-flx="app.sidebar-nav.other-community-item.guild-indicator-bar"
								/>
							</flx-app-guild-list-item-indicator>
						)}
					</AnimePresence>
					<flx-app-guild-list-item-frame
						className={flxElementClassName(styles.relative)}
						data-flx="app.sidebar-nav.other-community-item.frame"
					>
						<OtherCommunityIcon
							ref={iconRef}
							tabIndex={-1}
							className={clsx(styles.guildIcon, iconDataUrl === null && styles.guildIconNoImage)}
							to={iconTarget}
							from={false}
							tween={{duration: reducedMotion ? 0 : 0.07, ease: 'easeOut'}}
							style={iconStyle}
							data-flx="app.sidebar-nav.other-community-item.guild-icon"
						>
							{iconDataUrl === null && (
								<GuildAcronym name={name} data-flx="app.sidebar-nav.other-community-item.guild-icon-acronym" />
							)}
						</OtherCommunityIcon>
						<flx-app-guild-list-item-badge
							className={flxElementClassName(styles.guildBadge, mentions > 0 && styles.guildBadgeActive)}
							data-flx="app.sidebar-nav.other-community-item.guild-badge"
						>
							<MentionBadgeAnimated
								mentionCount={mentions}
								size="small"
								data-flx="app.sidebar-nav.other-community-item.mention-badge-animated"
							/>
						</flx-app-guild-list-item-badge>
						{voiceActivity !== null && (
							<VoiceBadge activity={voiceActivity} data-flx="app.sidebar-nav.other-community-item.voice-badge" />
						)}
					</flx-app-guild-list-item-frame>
				</div>
			</FocusRing>
		</Tooltip>
	);
});
