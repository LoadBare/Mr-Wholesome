CREATE TABLE `anonymousMessageStatus` (
	`userID` text NOT NULL,
	`guildID` text NOT NULL,
	`warnedDate` text,
	`warnedByID` text,
	`bannedDate` text,
	`bannedByID` text,
	CONSTRAINT `anonymousMessageStatus_pk` PRIMARY KEY(`userID`, `guildID`)
);
--> statement-breakpoint
CREATE TABLE `anonymousMessages` (
	`date` text PRIMARY KEY,
	`guildID` text NOT NULL,
	`authorID` text NOT NULL,
	`channelID` text NOT NULL,
	`messageID` text NOT NULL,
	`content` text NOT NULL
);
