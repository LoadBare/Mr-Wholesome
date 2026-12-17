import { and, eq } from "drizzle-orm";
import { LabelBuilder, ModalBuilder, ModalSubmitInteraction, TextInputBuilder, TextInputStyle } from "discord.js";
import * as schema from "../../db/schema.js";
import { database } from "../../lib/config.js";
import { AnonymousMessageModalHandler } from "../../modals/utility/anonymous-message.js";
import { CommandHandler } from "../command.js";

export class AnonymousMessageCommandHandler extends CommandHandler {
  async handle() {
    const status = await database
      .select()
      .from(schema.anonymousMessageStatus)
      .where(and(
        eq(schema.anonymousMessageStatus.userID, this.interaction.user.id),
        eq(schema.anonymousMessageStatus.guildID, this.guild.id)
      ))
      .get();

    if (status?.bannedDate) {
      await this.interaction.reply({ content: 'You are no longer able to send anonymous messages in this server.', ephemeral: true });
      return;
    }

    const messageModal = new ModalBuilder()
      .setCustomId(this.interaction.id)
      .setTitle('Anonymous Message');

    const messageLabel = new LabelBuilder()
      .setLabel('Message')
      .setTextInputComponent(
        new TextInputBuilder()
          .setCustomId('message')
          .setPlaceholder('This will be sent to the moderators anonymously.')
          .setRequired(true)
          .setMaxLength(4000)
          .setStyle(TextInputStyle.Paragraph)
      );

    messageModal.addLabelComponents(messageLabel);

    await this.interaction.showModal(messageModal);

    const filter = (i: ModalSubmitInteraction) => i.customId === this.interaction.id;
    const modalSubmitInteraction = await this.interaction.awaitModalSubmit({ filter, time: 10 * 60 * 1000 }).catch(() => { });
    if (!modalSubmitInteraction) return;

    new AnonymousMessageModalHandler(modalSubmitInteraction).handle();
  }
}
