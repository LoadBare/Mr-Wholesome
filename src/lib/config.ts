import { ButtonInteraction, ChatInputCommandInteraction, ColorResolvable, Colors, EmbedBuilder, escapeMarkdown, Guild, ModalSubmitInteraction, TextChannel, User } from 'discord.js';
import { drizzle } from 'drizzle-orm/node-sqlite';
import { client } from '../index.js';
import { channelIDs, dbFile } from '../private/config.js';
import { styleLog } from './utilities.js';

export const database = drizzle({
  connection: dbFile,
  // logger: process.env.NODE_ENV !== 'production'
});

export const xpCooldownCache: { [userID: string]: number; } = {};

export const EmbedColours = {
  Positive: Colors.Green,
  Neutral: Colors.Aqua,
  Negative: Colors.Red,
  Info: Colors.Purple,
};

export const baseEmbed = new EmbedBuilder().setColor(EmbedColours.Neutral).toJSON();

export const Images = {
  WatchedUser: 'https://cdn.discordapp.com/attachments/1297278175046533247/1298572168338083930/ic_fluent_person_note_24_filled.png?ex=671a0d13&is=6718bb93&hm=b494bb3f608a08225c554c78b37fe61e37fe3e116f90814ed29c7c3067f900f5&'
};

export function escapeAllFormatting(text: string | null) {
  return escapeMarkdown(text ?? '', { bulletedList: true, heading: true, maskedLink: true, numberedList: true });
}

export class EventHandler {
  get logChannel() {
    return client.channels.resolve(channelIDs.logs) as TextChannel;
  }
}

export abstract class BaseInteractionHandler {
  private baseInteraction: ButtonInteraction | ChatInputCommandInteraction | ModalSubmitInteraction;
  protected guild: Guild;

  constructor(interaction: ButtonInteraction | ChatInputCommandInteraction | ModalSubmitInteraction) {
    this.baseInteraction = interaction;
    this.guild = interaction.guild!;
  }

  protected abstract handle(): Promise<void>;

  protected simpleEmbed(description: string, colour: ColorResolvable = EmbedColours.Info) {
    return new EmbedBuilder().setDescription(description).setColor(colour);
  }

  protected async userInGuild(userID: string) {
    const member = this.guild.members.cache.get(userID);
    return member;
  }

  protected async handleError(error: string, log: boolean = false, filename?: string) {
    if (log && !filename) {
      throw new Error("Filename must be provided if logging is enabled");
    }

    const options = { embeds: [this.simpleEmbed(`❌ ${error}`, EmbedColours.Negative)] };

    if (this.baseInteraction.replied || this.baseInteraction.deferred) {
      await this.baseInteraction.editReply(options);
    } else {
      await this.baseInteraction.reply(options);
    }

    if (log && filename) {
      styleLog(error, false, filename);
    }
  }

  protected async messageUser(user: User, content: string, colour: ColorResolvable) {
    const messageEmbed = new EmbedBuilder()
      .setDescription(content)
      .setTimestamp()
      .setColor(colour);

    const message = await user.send({ embeds: [messageEmbed] }).catch(() => false);
    return message;
  }
}
