import { Collection, Events, GuildMember } from 'discord.js';
import { client } from '../index.js';
import { commands } from '../lib/command-definitions.js';
import { EventHandler } from '../lib/config.js';
import Scheduler from '../lib/scheduler.js';
import { styleLog } from '../lib/utilities.js';

class ReadyHandler extends EventHandler {
  handle() {
    this.logClientReady();
    this.fetchAllGuildMembers();
    this.registerCommands();
  }

  private logClientReady() {
    styleLog(`Logged in as ${client.user?.tag}! [${client.user?.id}]`, true, 'ready.js');
  }

  private async registerCommands() {
    const guild = client.guilds.cache.first();
    if (!guild) return;

    await guild.commands.set(commands)
      .then(() => styleLog(`Registered ${commands.length} commands in ${guild.name}!`, true, 'ready.js'))
      .catch((e) => styleLog('Error registering commands!', false, 'ready.js', e));
  }

  // This is done so all guild members are immediately cached meaning events will be logged from them
  private async fetchAllGuildMembers() {
    const fetchedGuildMembers: Array<Promise<Collection<string, GuildMember>>> = [];

    client.guilds.cache.forEach((guild) => {
      if (guild.available) {
        fetchedGuildMembers.push(guild.members.fetch());
      }
    });

    await Promise.all(fetchedGuildMembers);

    this.startScheduler();
  }

  private startScheduler() {
    new Scheduler().start();
  }
}

client.once(Events.ClientReady, async () => {
  new ReadyHandler().handle();
});
