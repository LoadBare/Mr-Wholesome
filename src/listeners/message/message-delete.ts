import {
  AuditLogEvent, EmbedBuilder, Events, Guild, Message
} from 'discord.js';
import { eq } from 'drizzle-orm';
import * as schema from '../../db/schema.js';
import { client } from '../../index.js';
import { EmbedColours, EventHandler, Images, baseEmbed, database } from '../../lib/config.js';
import { channelIgnoresEvents, storeAttachments } from '../../lib/utilities.js';

class MessageDeleteHandler extends EventHandler {
  message: Message<true>;
  guild: Guild;

  constructor(message: Message<true>) {
    super();
    this.message = message;
    this.guild = message.guild;
  }

  async handle() {
    const channelHasEventsIgnored = await channelIgnoresEvents(this.message.guildId, this.message.channelId);
    if (channelHasEventsIgnored || this.message.author.bot) return;

    this.logDeletedMessage();
  }

  private async getMessageDeleter() {
    const auditLogs = await this.guild.fetchAuditLogs({ type: AuditLogEvent.MessageDelete });
    const latestAuditLog = auditLogs.entries.at(0);
    let messageDeleter = this.message.author.username;

    if (
      latestAuditLog
      && latestAuditLog.targetId === this.message.author.id
      && (Date.now() - 10000) < latestAuditLog.createdTimestamp
    ) {
      messageDeleter = latestAuditLog.executor?.username ?? '???';
    }

    return messageDeleter;
  }

  private async logDeletedMessage() {
    const embeddable = /^image\/(png|jpe?g|gif|webp)\b/;

    const storedAttachments = await storeAttachments(this.message);

    const userWhoDeletedMessage = await this.getMessageDeleter();

    const embedDescription = [
      `### Deleted by @${userWhoDeletedMessage}`,
    ];

    const embed = new EmbedBuilder(baseEmbed)
      .setTitle(`Message Deleted in ${this.message.channel}`)
      .setFooter({
        text: `@${this.message.author.username} • Author ID: ${this.message.author.id}`,
        iconURL: this.message.author.displayAvatarURL(),
      })
      .setTimestamp()
      .setColor(EmbedColours.Negative);

    if (this.message.content) {
      embedDescription.push('### Message', this.message.content);
    }

    if (storedAttachments.length > 0) {
      embedDescription.push('### Attachments', storedAttachments.map((a) => `- ${a.maskedLink}`).join('\n'));
    }

    if (
      storedAttachments.length === 1
      && storedAttachments[0].link
      && embeddable.test(storedAttachments[0].type)
    ) {
      embed.setImage(storedAttachments[0].link);
    }

    embed.setDescription(embedDescription.join('\n'));

    const watchlist = await this.fetchWatchlist();
    const userOnWatchlist = watchlist.map((note) => note.watchedID).includes(this.message.author.id);
    if (userOnWatchlist) embed.setThumbnail(Images.WatchedUser);

    super.logChannel.send({ embeds: [embed] });
  }

  // == Database Methods ==
  private async fetchWatchlist() {
    const result = await database
      .select()
      .from(schema.notes)
      .where(eq(schema.notes.guildID, this.message.guildId!));

    return result;
  }
}

client.on(Events.MessageDelete, (message) => {
  if (!message.inGuild()) return;
  new MessageDeleteHandler(message).handle();
});
