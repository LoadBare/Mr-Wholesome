import { EmbedBuilder, ModalSubmitInteraction } from "discord.js";
import { BaseInteractionHandler, EmbedColours } from "../lib/config.js";

export abstract class ModalHandler extends BaseInteractionHandler {
  protected interaction: ModalSubmitInteraction;

  constructor(interaction: ModalSubmitInteraction) {
    super(interaction);
    this.interaction = interaction;
  }

  abstract handle(): Promise<void>;

  protected async handleError(errorString: string) {
    const errorEmbed = new EmbedBuilder()
      .setDescription(`❌ ${errorString}`)
      .setColor(EmbedColours.Negative);

    if (this.interaction.replied) await this.interaction.editReply({ embeds: [errorEmbed] });
    else await this.interaction.reply({ embeds: [errorEmbed] });
  }
}
