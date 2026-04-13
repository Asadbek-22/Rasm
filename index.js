"use strict";

/**
 * Telegram Image Generator Bot
 * Node.js 18+ (CommonJS)
 */

require("dotenv").config();

const TelegramBot = require("node-telegram-bot-api");
const https = require("https");

// ===================== CONFIG =====================
const TOKEN = process.env.BOT_TOKEN;

if (!TOKEN) {
  console.error("❌ BOT_TOKEN topilmadi. .env faylni tekshiring.");
  process.exit(1);
}

// IPv4 majburlash uchun agent
const agent = new https.Agent({
  family: 4, // 🔥 IPv6 muammosini hal qiladi
  keepAlive: true,
});

// Telegram bot instance
const bot = new TelegramBot(TOKEN, {
  polling: {
    interval: 1000,
    autoStart: true,
    params: {
      timeout: 10,
    },
  },
  request: {
    agent: agent,
  },
});

// ===================== GLOBALS =====================
const userCooldowns = new Map();
const COOLDOWN_MS = 15000;

// ===================== UTILS =====================
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildImageUrl(prompt) {
  const seed = Math.floor(Math.random() * 1000000000);

  const encodedPrompt = encodeURIComponent(prompt);

  return `https://image.pollinations.ai/prompt/${encodedPrompt}?width=1024&height=1024&seed=${seed}&nologo=true&enhance=true`;
}

async function generateImageBuffer(prompt, retries = 3) {
  const url = buildImageUrl(prompt);

  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, {
        agent,
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const arrayBuffer = await res.arrayBuffer();
      return Buffer.from(arrayBuffer);
    } catch (err) {
      console.error(`❌ Rasm olish xatosi (${i + 1}/${retries}):`, err.message);

      if (i < retries - 1) {
        await sleep(2000 + i * 1000);
      } else {
        throw err;
      }
    }
  }
}

function checkCooldown(userId) {
  const now = Date.now();
  const last = userCooldowns.get(userId);

  if (last && now - last < COOLDOWN_MS) {
    return false;
  }

  userCooldowns.set(userId, now);
  return true;
}

async function handlePrompt(msg, prompt) {
  const chatId = msg.chat.id;
  const userId = msg.from.id;

  if (!checkCooldown(userId)) {
    return bot.sendMessage(chatId, "⏳ Iltimos, biroz kuting (15 soniya cooldown).");
  }

  try {
    await bot.sendChatAction(chatId, "upload_photo");

    const imageBuffer = await generateImageBuffer(prompt, 3);

    await bot.sendPhoto(chatId, imageBuffer, {
      caption: `🎨 Prompt: ${prompt}`,
    });
  } catch (err) {
    console.error("❌ handlePrompt error:", err);

    await bot.sendMessage(
      chatId,
      "❌ Rasm generatsiya qilishda xatolik yuz berdi. Keyinroq qayta urinib ko‘ring."
    );
  }
}

// ===================== COMMANDS =====================
bot.onText(/^\/start$/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    `👋 Salom!\n\nMen rasm chizuvchi botman.\n\n📌 Foydalanish:\n/img mushuk kosmosda\n\nYoki oddiy matn yozing 🙂`
  );
});

bot.onText(/^\/help$/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    `ℹ️ Yordam:\n\n/img <matn> - rasm yaratadi\n\nMisol:\n/img robot kelajak shaharda`
  );
});

bot.onText(/^\/img (.+)/, (msg, match) => {
  const prompt = match[1];
  handlePrompt(msg, prompt);
});

// Oddiy text ham prompt sifatida
bot.on("message", (msg) => {
  if (!msg.text) return;

  if (msg.text.startsWith("/")) return;

  handlePrompt(msg, msg.text);
});

// ===================== ERROR HANDLERS =====================
bot.on("polling_error", (err) => {
  console.error("❌ Polling xatosi:", err.code, err.message);
});

process.on("unhandledRejection", (err) => {
  console.error("❌ UnhandledRejection:", err);
});

process.on("uncaughtException", (err) => {
  console.error("❌ UncaughtException:", err);
});

console.log("✅ Bot ishga tushdi...");