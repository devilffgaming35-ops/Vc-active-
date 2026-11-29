const { Client } = require('discord.js-selfbot-v13');
const express = require('express');
const app = express();

// Render সার্ভার সচল রাখার জন্য এক্সপ্রেস পোর্ট
const port = process.env.PORT || 8080;

// রেন্ডারের Environment থেকে ৭টি টোকেন নেওয়া হচ্ছে (খালি থাকলে এড়িয়ে যাবে)
const TOKENS = [
  process.env.DISCORD_TOKEN,
  process.env.DISCORD_TOKEN_2,
  process.env.DISCORD_TOKEN_3,
  process.env.DISCORD_TOKEN_4,
  process.env.DISCORD_TOKEN_5,
  process.env.DISCORD_TOKEN_6,
  process.env.DISCORD_TOKEN_7
].filter(Boolean);

app.get('/', (req, res) => {
  res.send(`${TOKENS.length}টি অ্যাকাউন্ট ২৪ ঘণ্টা আনমিউট অবস্থায় ভিসি-তে সক্রিয় আছে!`);
});
app.listen(port, () => console.log(`Server running on port ${port}`));

const VC_ID = '1126797582715326524';

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

process.on('unhandledRejection', (err) => console.error('Unhandled rejection:', err && err.message ? err.message : err));
process.on('uncaughtException', (err) => console.error('Uncaught exception:', err && err.message ? err.message : err));

TOKENS.forEach((token, index) => {
  const startClient = async () => {
    try {
      const client = new Client({
        checkUpdate: false,
        syncStatus: false,
        patchVoice: true,
        messageCacheMaxSize: 0,
        messageCacheLifetime: 0,
        messageSweepInterval: 0,
        ws: { properties: { "\$os": "Windows", "browser": "Discord Client", "release_channel": "stable" } }
      });

      client.on('error', (err) => console.error(`[ID ${index + 1}] ক্লায়েন্ট এরর:`, err.message));

      const connectToVC = async () => {
        try {
          const channel = await client.channels.fetch(VC_ID);
          if (channel) {
            const connection = await client.voice.joinChannel(channel, {
              selfMute: false,
              selfDeaf: false,
              selfVideo: false
            });
            console.log(`[ID ${index + 1}] ${client.user.tag} আনমিউট অবস্থায় ভিসি-তে জয়েন করেছে।`);

            if (connection) {
              const keepVoiceAlive = () => {
                if (client.ws.status !== 0) return;
                try {
                  connection.setSpeaking(true);
                  setTimeout(() => { try { connection.setSpeaking(false); } catch(e){} }, 1000);
                } catch (e) {}
                setTimeout(keepVoiceAlive, 25000);
              };
              keepVoiceAlive();
            }
          }
        } catch (err) {
          console.error(`[ID ${index + 1}] ভিসি জয়েন এরর:`, err.message);
          setTimeout(connectToVC, 15000);
        }
      };

      client.on('ready', async () => {
        console.log(`[ID ${index + 1}] ${client.user.tag} লগইন সফল!`);
        await delay(3000);
        await connectToVC();
      });

      client.on('shardDisconnect', () => {
        console.log(`[ID ${index + 1}] ডিসকানেক্টেড! ৭ সেকেন্ড পর আবার চেষ্টা করা হচ্ছে...`);
        setTimeout(() => client.login(token).catch(e => {}), 7000);
      });

      setTimeout(() => {
        client.login(token).catch(err => console.error(`[ID ${index + 1}] লগইন ব্যর্থ!`));
      }, index * 6000);
    } catch (err) {
      console.error(`[ID ${index + 1}] সেটআপ এরর:`, err.message);
    }
  };

  startClient();
});
