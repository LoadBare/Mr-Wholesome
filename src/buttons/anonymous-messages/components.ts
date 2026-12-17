import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from "discord.js";
import { formatShortDate } from "../../lib/utilities.js";

export interface AnonymousMessageStatus {
  warnedDate: string | null;
  bannedDate: string | null;
}

export function anonymousMessageButtons(messageDate: string, status?: AnonymousMessageStatus | null) {
  const warned = status?.warnedDate ?? null;
  const banned = status?.bannedDate ?? null;

  const warnButton = new ButtonBuilder()
    .setCustomId(`anon:warn:${messageDate}`)
    .setStyle(ButtonStyle.Primary)
    .setLabel(warned ? `Warned On ${formatShortDate(Number(warned))}` : 'Warn')
    .setDisabled(Boolean(warned) || Boolean(banned));

  const banButton = new ButtonBuilder()
    .setCustomId(`anon:ban:${messageDate}`)
    .setStyle(ButtonStyle.Danger)
    .setLabel(banned ? `Banned On ${formatShortDate(Number(banned))}` : 'Ban')
    .setDisabled(Boolean(banned));

  return new ActionRowBuilder<ButtonBuilder>().setComponents(warnButton, banButton);
}
