import { ActionRowBuilder, ButtonBuilder, ButtonInteraction, ButtonStyle, ComponentType, EmbedBuilder, heading, HeadingLevel, italic, TextChannel } from "discord.js";
import { and, eq } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { client } from "../../index.js";
import { baseEmbed, database, EmbedColours } from "../../lib/config.js";
import { formatShortDate } from "../../lib/utilities.js";
import { ButtonHandler } from "../button-handler.js";
import { anonymousMessageButtons } from "./components.js";

type Action = 'warn' | 'ban';
type AnonymousMessage = typeof schema.anonymousMessages.$inferSelect;
type Status = typeof schema.anonymousMessageStatus.$inferSelect;

export class anonymousMessageButtonsHandler extends ButtonHandler {
  constructor(interaction: ButtonInteraction) {
    super(interaction);
  }

  async handle() {
    if (!this.interaction.memberPermissions?.has('BanMembers')) {
      await this.interaction.reply({ content: 'You need the Ban Members permission to action anonymous messages.', ephemeral: true });
      return;
    }

    const [, action, messageDate] = this.interaction.customId.split(':');
    if ((action !== 'warn' && action !== 'ban') || !messageDate) return;

    await this.interaction.deferReply({ ephemeral: true });

    const anonymousMessage = await database
      .select()
      .from(schema.anonymousMessages)
      .where(eq(schema.anonymousMessages.date, messageDate))
      .get();
    if (!anonymousMessage) return this.handleError('Could not find this anonymous message in the database.');

    const authorMessages = await this.fetchAuthorMessages(anonymousMessage);

    const existingStatus = await this.fetchStatus(anonymousMessage);
    if (this.alreadyApplied(action, existingStatus)) {
      await this.updateAllMessages(authorMessages, existingStatus);
      return this.replyAlreadyApplied(action, existingStatus);
    }

    const confirmed = await this.confirm(action, authorMessages.length);
    if (!confirmed) return;

    // Another moderator may have confirmed whilst this prompt was open.
    const latestStatus = await this.fetchStatus(anonymousMessage);
    if (this.alreadyApplied(action, latestStatus)) {
      await this.updateAllMessages(authorMessages, latestStatus);
      return this.replyAlreadyApplied(action, latestStatus);
    }

    const status = await this.applyStatus(action, anonymousMessage);
    if (!status) return this.handleError(`An error occurred whilst recording the ${action}, please try again.`);

    const notified = await this.notifyAuthor(action, anonymousMessage.authorID);
    const updatedCount = await this.updateAllMessages(authorMessages, status);

    const embedDescription = [
      `✅ The author of this anonymous message has been${notified ? ' notified and' : ''} ${action === 'warn' ? 'warned' : 'banned from sending anonymous messages'}.`,
      `Updated the buttons on ${updatedCount} of ${authorMessages.length} of their messages.`
    ];
    if (!notified) embedDescription.push('', italic('⚠️ User has DMs disabled, unable to notify.'));

    const embed = new EmbedBuilder(baseEmbed).setDescription(embedDescription.join('\n'));
    await this.interaction.editReply({ embeds: [embed], components: [] });
  }

  private alreadyApplied(action: Action, status: Status | undefined) {
    if (!status) return false;
    return action === 'warn' ? Boolean(status.warnedDate) : Boolean(status.bannedDate);
  }

  private async replyAlreadyApplied(action: Action, status: Status | undefined) {
    const date = action === 'warn' ? status?.warnedDate : status?.bannedDate;
    const when = date ? ` on ${formatShortDate(Number(date))}` : '';
    const embed = this.simpleEmbed(`ℹ️ The author of this message was already ${action === 'warn' ? 'warned' : 'banned'}${when}.`, EmbedColours.Neutral);
    await this.interaction.editReply({ embeds: [embed], components: [] });
  }

  private async confirm(action: Action, messageCount: number) {
    const verb = action === 'warn' ? 'Warn' : 'Ban';
    const consequence = action === 'warn'
      ? 'They will receive a generic warning DM.'
      : 'They will receive a generic DM and will no longer be able to send anonymous messages.';

    const confirmationEmbed = new EmbedBuilder(baseEmbed)
      .setTitle(`You're About To ${verb} The Author Of This Anonymous Message`)
      .setDescription([
        consequence,
        `The buttons on all ${messageCount} of their anonymous message${messageCount === 1 ? '' : 's'} will be updated.`
      ].join('\n'));

    const confirmationButtons = new ActionRowBuilder<ButtonBuilder>()
      .setComponents(
        new ButtonBuilder()
          .setCustomId('yes')
          .setLabel(`${verb} Author`)
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId('no')
          .setLabel('Cancel')
          .setStyle(ButtonStyle.Secondary)
      );

    const message = await this.interaction.editReply({ embeds: [confirmationEmbed], components: [confirmationButtons] });

    const filter = (i: ButtonInteraction) => i.user.id === this.interaction.user.id;
    const confirmation = await message.awaitMessageComponent({ filter, componentType: ComponentType.Button, time: 60 * 1000 }).catch(() => { });

    if (!confirmation) {
      confirmationEmbed
        .setTitle(`${verb} Cancelled`)
        .setDescription(`No input detected after 60 seconds, ${action} has been cancelled.`)
        .setColor(EmbedColours.Negative);

      await this.interaction.editReply({ embeds: [confirmationEmbed], components: [] });
      return false;
    }

    await confirmation.deferUpdate();

    if (confirmation.customId === 'no') {
      confirmationEmbed
        .setTitle(`${verb} Cancelled`)
        .setDescription(`${verb} has been cancelled by user.`)
        .setColor(EmbedColours.Neutral);

      await this.interaction.editReply({ embeds: [confirmationEmbed], components: [] });
      return false;
    }

    return true;
  }

  private async notifyAuthor(action: Action, authorID: string) {
    const user = await client.users.fetch(authorID).catch(() => null);
    if (!user) return false;

    const content = action === 'warn'
      ? [
        heading(`⚠️ Abuse of the Anonymous Message System`, HeadingLevel.Three),
        'The anonymous feedback system exists to allow community members to provide feedback or suggestions without anxiety of repercussion, and abusing it will result in your account being unable to submit further feedback.',
        '',
        'Abuse of the anonymous feedback system looks like:',
        '- Compliments / pat-the-mods well-wishing',
        '- Unconstructive vitriol',
        '- Any behaviour that violates community or Discord terms and guidelines',
        '',
        'This is your one and only warning, continued abuse will result in you being blocked from submitting further anonymous messages.'
      ].join('\n')
      : [
        heading(`🚫 Anonymous messaging disabled`, HeadingLevel.Three),
        'Due to a recent anonymous message you submitted, you are no longer able to send anonymous messages.'
      ].join('\n');

    const sent = await this.messageUser(user, content, action === 'warn' ? 'Yellow' : 'Red');
    return Boolean(sent);
  }

  private async updateAllMessages(messages: AnonymousMessage[], status: Status | undefined) {
    const results = await Promise.all(messages.map(async (row) => {
      const channel = await client.channels.fetch(row.channelID).catch(() => null);
      if (!channel || !(channel instanceof TextChannel)) return false;

      const message = await channel.messages.fetch(row.messageID).catch(() => null);
      if (!message) return false;

      return message
        .edit({ components: [anonymousMessageButtons(row.date, status)] })
        .then(() => true)
        .catch(() => false);
    }));

    return results.filter(Boolean).length;
  }

  // == Database Methods ==
  private async fetchStatus(anonymousMessage: AnonymousMessage) {
    return database
      .select()
      .from(schema.anonymousMessageStatus)
      .where(and(
        eq(schema.anonymousMessageStatus.userID, anonymousMessage.authorID),
        eq(schema.anonymousMessageStatus.guildID, anonymousMessage.guildID)
      ))
      .get();
  }

  private async fetchAuthorMessages(anonymousMessage: AnonymousMessage) {
    return database
      .select()
      .from(schema.anonymousMessages)
      .where(and(
        eq(schema.anonymousMessages.authorID, anonymousMessage.authorID),
        eq(schema.anonymousMessages.guildID, anonymousMessage.guildID)
      ));
  }

  private async applyStatus(action: Action, anonymousMessage: AnonymousMessage) {
    const now = Date.now().toString();
    const byID = this.interaction.user.id;
    const change = action === 'warn'
      ? { warnedDate: now, warnedByID: byID }
      : { bannedDate: now, bannedByID: byID };

    try {
      return await database
        .insert(schema.anonymousMessageStatus)
        .values({ userID: anonymousMessage.authorID, guildID: anonymousMessage.guildID, ...change })
        .onConflictDoUpdate({
          target: [schema.anonymousMessageStatus.userID, schema.anonymousMessageStatus.guildID],
          set: change
        })
        .returning()
        .get();
    } catch {
      return undefined;
    }
  }
}
