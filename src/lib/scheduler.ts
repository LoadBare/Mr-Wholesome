import { commaListsAnd } from "common-tags";
import { Cron } from "croner";
import { GuildMember, TextChannel } from "discord.js";
import { eq } from "drizzle-orm";
import * as schema from "../db/schema.js";
import { client } from "../index.js";
import { channelIDs, roleIDs, userIDs } from "../private/config.js";
import { database } from "./config.js";
import { formatDate, styleLog } from "./utilities.js";

export default class Scheduler {
  // The bot is only ever in one guild, and the scheduler starts after the guild has been cached
  private get guild() {
    return client.guilds.cache.first()!;
  }

  start() {
    new Cron('0 0 0 * * *', () => this.birthdayScheduler()); // At 12:00 AM
  }

  private async birthdayScheduler() {
    await this.postBirthdayMessage();
    await this.updateBirthdayRole();
  }

  private async postBirthdayMessage() {
    const birthdays = await this.fetchTodaysBirthdays();
    const birthdayMembers = birthdays
      .map((birthday) => this.guild.members.cache.get(birthday.id))
      .filter((member) => member instanceof GuildMember);

    if (birthdayMembers.length === 0) return;

    const akialyne = this.guild.members.cache.get(userIDs.akialyne);
    if (!akialyne) return styleLog('Error fetching Akialyne member!', false, 'scheduler.js');

    const birthdayMembersString = birthdayMembers.map((member) => {
      if (member === akialyne) return `*definitely not ${member.displayName}'s*`;
      else return `${member.displayName}'s`;
    });

    const isAkiaBirthday = birthdayMembers.includes(akialyne);
    const onlyAkiaBirthday = isAkiaBirthday && birthdayMembers.length === 1;

    const birthdayMessage = commaListsAnd`
      ### Today is ${birthdayMembersString} birthday!
      ${onlyAkiaBirthday ? `Please continue your day as normal!` : `Let's wish ${isAkiaBirthday ? `all *but ${akialyne}, since it is not her birthday,*` : `them`} a happy birthday 🥳`}
    `;

    const birthdayChannel = this.guild.channels.cache.get(channelIDs.birthday);
    if (!(birthdayChannel instanceof TextChannel)) return styleLog('Error fetching birthday channel from cache!', false, 'scheduler.js');
    await birthdayChannel.send(birthdayMessage);
  }

  private async updateBirthdayRole() {
    const birthdayRole = this.guild.roles.cache.get(roleIDs.birthday);
    if (!birthdayRole) return styleLog('Error fetching birthday role from cache!', false, 'scheduler.js');

    const akialyne = this.guild.members.cache.get(userIDs.akialyne);
    if (!akialyne) return styleLog('Error fetching Akialyne member!', false, 'scheduler.js');

    const birthdays = await this.fetchTodaysBirthdays();
    const birthdayMembers = birthdays
      .map((birthday) => this.guild.members.cache.get(birthday.id))
      .filter((member): member is GuildMember => member instanceof GuildMember);

    const nonBirthdayMembers = birthdayRole.members
      .map((member) => member) // Convert Collection to Array
      .filter((member) => !birthdayMembers.includes(member));

    if (!birthdayMembers.includes(akialyne) && !nonBirthdayMembers.includes(akialyne)) await akialyne.roles.add(birthdayRole);

    for (const member of birthdayMembers) {
      if (member === akialyne) await member.roles.remove(birthdayRole);
      else await member.roles.add(birthdayRole);
    };

    for (const member of nonBirthdayMembers) {
      if (member === akialyne) continue;
      await member.roles.remove(birthdayRole);
    }
  }

  // == DATABASE METHODS ==
  private async fetchTodaysBirthdays() {
    const date = formatDate(new Date().getUTCDate(), new Date().getUTCMonth());
    const birthdays = await database
      .select()
      .from(schema.birthdays)
      .where(eq(schema.birthdays.date, date));

    return birthdays;
  }
}
