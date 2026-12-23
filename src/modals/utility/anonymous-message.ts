import { and, eq } from "drizzle-orm";
import { EmbedBuilder, ModalSubmitInteraction, TextChannel } from "discord.js";
import { anonymousMessageButtons } from "../../buttons/anonymous-messages/components.js";
import * as schema from "../../db/schema.js";
import { client } from "../../index.js";
import { baseEmbed, database, EmbedColours } from "../../lib/config.js";
import { channelIDs } from "../../private/config.js";
import { styleLog } from "../../lib/utilities.js";
import { ModalHandler } from "../handler.js";

export class AnonymousMessageModalHandler extends ModalHandler {
  private content: string;

  constructor(interaction: ModalSubmitInteraction) {
    super(interaction);
    this.content = interaction.fields.getTextInputValue('message');
  }

  async handle() {
    await this.interaction.deferReply({ ephemeral: true });

    const authorID = this.interaction.user.id;
    const guildID = this.guild.id;

    const status = await database
      .select()
      .from(schema.anonymousMessageStatus)
      .where(and(
        eq(schema.anonymousMessageStatus.userID, authorID),
        eq(schema.anonymousMessageStatus.guildID, guildID)
      ))
      .get();

    if (status?.bannedDate) return this.handleError('You are no longer able to send anonymous messages in this server.');

    const channel = await client.channels.fetch(channelIDs.anonymous).catch(() => null);
    if (!channel || !(channel instanceof TextChannel)) {
      styleLog('Anonymous messages channel could not be fetched, check ANONYMOUS_MESSAGES_CHANNEL_ID.', false, 'anonymous-message.js');
      return this.handleError('Anonymous messages are not configured correctly, please let a moderator know.');
    }

    const date = Date.now().toString();

    const messageEmbed = new EmbedBuilder(baseEmbed)
      .setTitle('Anonymous Message')
      .setDescription(this.content)
      .setFooter({ text: `ID: ${date}` })
      .setTimestamp();

    const posted = await channel
      .send({ embeds: [messageEmbed], components: [anonymousMessageButtons(date, status)] })
      .catch(() => null);
    if (!posted) {
      styleLog('Failed to post an anonymous message to the moderator channel.', false, 'anonymous-message.js');
      return this.handleError('An error occurred whilst sending your message, please try again.');
    }

    const recorded = await database
      .insert(schema.anonymousMessages)
      .values({ date, guildID, authorID, channelID: channel.id, messageID: posted.id, content: this.content })
      .then(() => true)
      .catch(() => false);

    if (!recorded) {
      await posted.delete().catch(() => { });
      styleLog('Failed to record an anonymous message in the database.', false, 'anonymous-message.js');
      return this.handleError('An error occurred whilst saving your message, please try again.');
    }

    const embed = this.simpleEmbed('✅ Your anonymous message has been sent to the moderators.', EmbedColours.Positive);
    await this.interaction.editReply({ embeds: [embed] });
  }
}
