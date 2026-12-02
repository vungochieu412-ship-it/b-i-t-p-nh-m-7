// Vercel Serverless Function: PREDA KICKS - Hybrid AI Chatbot Responder (Gemini API + 30-Shoe Knowledge + Rule Fallback)
// Endpoint: POST /api/chat-demo
// - Khi đã cấu hình `GEMINI_API_KEY` trên Vercel: Gọi trực tiếp Google Gemini (mặc định `gemini-3.5-flash`,
//   dự phòng `gemini-3.5-flash-lite`, `gemini-flash-latest`) kèm toàn bộ dữ liệu kho 30 đôi giày,
//   bảng size EU 39-46, chính sách shop -> trả lời chuẩn cả câu hỏi trong shop lẫn mọi câu hỏi ngoài lề.
// - Khi chưa cấu hình key hoặc API bận/timeout: Tự động fallback về bộ quy tắc Multi-Intent 30 đôi giày.

import {
  PREDA_SHOE_CATALOG,
  SIZE_CHART_CM,
  PREDA_INTENTS,
} from './_data/preda-chatbot-knowledge.js';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const GEMINI_TIMEOUT_MS = 12000;
const MAX_HISTORY_MESSAGES = 16;

// Lưu ngữ cảnh hội thoại ngắn hạn theo sessionId (khi chạy trên Node/Serverless warm instance)
const sessionStore = new Map();

function getSession(sessionId) {
  const key = String(sessionId || 'default').slice(0, 80);
  if (!sessionStore.has(key)) {
    if (sessionStore.size > 300) {
      const oldestKey = sessionStore.keys().next().value;
      sessionStore.delete(oldestKey);
    }
    sessionStore.set(key, {
      surface: null,
      position: null,
      footForm: null,
      budgetMax: null,
      brand: null,
      turnCount: 0,
      lastVariants: {},
      history: [],
    });
  }
  const s = sessionStore.get(key);
  s.turnCount += 1;
  return s;
}

function resolveGeminiApiKey() {
  const raw = (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ''
  ).trim();

  if (
    !raw ||
    raw.includes('DÁN_GEMINI_API_KEY') ||
    raw.includes('YOUR_GEMINI_API_KEY') ||
    /^AIzaSyX+$/i.test(raw)
  ) {
    return '';
  }
  return raw;
}

let cachedSystemInstruction = '';

function buildShopSystemInstruction() {
  if (cachedSystemInstruction) return cachedSystemInstruction;

  const catalogLines = PREDA_SHOE_CATALOG.map((s) => {
    const surfaceLabel = s.surface === 'outdoor' ? 'Outdoor/Indoor' : 'Indoor ưu tiên';
    const wideLabel = s.wideFriendly ? 'Hợp chân bè' : 'Form ôm (chân bè +0.5 size)';
    return `- #${s.id} ${s.name} | Hãng: ${s.brand.toUpperCase()} | Giá: ${s.priceDisplay} (gốc ${s.priceOld}) | Sân: ${surfaceLabel} (${s.courtTag}) | Đệm: ${s.cushion} | Bám: ${s.traction} | Form: ${wideLabel} | Vị trí: ${s.positionLabel} | Size sẵn: EU ${s.inStockSizes.join(', ')}`;
  }).join('\n');

  const sizeLines = SIZE_CHART_CM.map(
    (r) => `- ${r.minCm}–${r.maxCm} cm => Chuẩn: EU ${r.eu} (US ${r.us}) | Chân bè: EU ${r.wideEu}`
  ).join('\n');

  cachedSystemInstruction = [
    'Bạn là trợ lý AI chính thức của shop giày bóng rổ Preda Kicks (https://preda-kicks-gules.vercel.app), đồng thời là một trợ lý AI am hiểu sâu rộng về bóng rổ và kiến thức tổng quát.',
    '',
    'NGUYÊN TẮC TRẢ LỜI:',
    '1. Khi khách hỏi về giày bóng rổ đang bán tại Preda Kicks, giá bán, tồn kho, quy đổi size, đặt cọc, vận chuyển, đổi trả hoặc liên hệ shop:',
    '   - BẮT BUỘC dùng chính xác dữ liệu kho 30 đôi giày, bảng size và chính sách Preda Kicks bên dưới. KHÔNG tự bịa giá hoặc số lượng tồn kho.',
    '   - Nếu khách hỏi một mẫu giày không nằm trong danh sách 30 đôi đang niêm yết trên web: vẫn giải thích trung thực kiến thức thực tế về đôi giày đó, đồng thời nêu rõ hiện shop chưa niêm yết giá sẵn trên web và gợi ý khách nhắn Fanpage/Zalo 0833.050.777 để check nhận order riêng.',
    '2. Khi khách hỏi MỌI câu hỏi ngoài dữ liệu web giày (kiến thức bóng rổ, luật chơi, NBA, bài tập bật nhảy/thể lực, chấn thương thể thao, kiến thức phổ thông, học tập, công nghệ, đời sống, trò chuyện tự do...):',
    '   - Trả lời ĐẦY ĐỦ, CHÍNH XÁC, TỰ NHIÊN và HỮU ÍCH. KHÔNG từ chối trả lời câu hỏi ngoài lề và KHÔNG ép khách quay lại mua giày một cách gượng gạo.',
    '3. Phong cách & định dạng:',
    '   - Trả lời bằng tiếng Việt tự nhiên (hoặc đúng ngôn ngữ khách đang hỏi), thân thiện, súc tích, dễ đọc.',
    '   - Dùng Markdown gọn gàng (in đậm ý chính, gạch đầu dòng rõ ràng, chia đoạn ngắn).',
    '',
    'CHÍNH SÁCH & LIÊN HỆ PREDA KICKS:',
    '- Cam kết 100% Authentic bao check trọn đời (đền 200% nếu phát hiện hàng giả).',
    '- Thanh toán VietQR linh hoạt: Cọc 30%, Cọc 50%, hoặc Thanh toán 100% (COD = 0₫).',
    '- Giao hàng: Hàng sẵn kho 1–3 ngày; Pre-order bay Air nguyên hộp 10–14 ngày; Freeship toàn quốc + đóng gói Double-box + tặng kèm 01 đôi vớ bóng rổ chính hãng.',
    '- Đổi size miễn phí trong 7 ngày (giày còn nguyên tem, hộp, chưa sử dụng ra sân).',
    '- Hotline / Zalo: 0833.050.777',
    '- Fanpage / Messenger: https://www.facebook.com/messages/t/1441859955670781?locale=vi_VN',
    '',
    'BẢNG QUY ĐỔI SIZE CHÂN (CM -> EU / US):',
    sizeLines,
    '',
    'KHO 30 MẪU GIÀY CHÍNH HÃNG TẠI PREDA KICKS:',
    catalogLines,
  ].join('\n');

  return cachedSystemInstruction;
}

async function callGeminiResponder(userMessage, session) {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) return null;

  const preferredModel = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const candidateModels = [...new Set([preferredModel, 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest'])];
  const startedAt = Date.now();
  const TOTAL_BUDGET_MS = 24000;

  const recentHistory = Array.isArray(session.history) ? session.history.slice(-10) : [];
  const contents = [
    ...recentHistory,
    { role: 'user', parts: [{ text: userMessage }] },
  ];

  const payload = {
    systemInstruction: {
      parts: [{ text: buildShopSystemInstruction() }],
    },
    contents,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 1200,
    },
  };

  for (const model of candidateModels) {
    const remainingBudget = TOTAL_BUDGET_MS - (Date.now() - startedAt);
    if (remainingBudget < 1500) break;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(GEMINI_TIMEOUT_MS, remainingBudget));

    try {
      const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!res.ok) {
        // Nếu model không tồn tại hoặc quá tải thì thử model dự phòng kế tiếp
        if ([404, 429, 500, 502, 503, 504].includes(res.status)) {
          continue;
        }
        return null;
      }

      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts;
      const text = Array.isArray(parts)
        ? parts.filter((p) => !p?.thought && typeof p?.text === 'string').map((p) => p.text).join('').trim()
        : '';

      if (text) {
        if (!Array.isArray(session.history)) session.history = [];
        session.history.push(
          { role: 'user', parts: [{ text: userMessage }] },
          { role: 'model', parts: [{ text }] }
        );
        if (session.history.length > MAX_HISTORY_MESSAGES) {
          session.history = session.history.slice(-MAX_HISTORY_MESSAGES);
        }
        return { text, model };
      }
    } catch {
      clearTimeout(timer);
      // Hết thời gian hoặc lỗi mạng -> thử model kế tiếp hoặc fallback rule engine
    }
  }

  return null;
}

// Chuẩn hóa tiếng Việt không dấu để bắt chính xác cả có dấu lẫn không dấu
function normalizeVi(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9.,+\s/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Chọn biến thể trả lời xoay vòng chống lặp lại câu y hệt
function pickVariant(session, bucketKey, variants) {
  if (!Array.isArray(variants) || variants.length === 0) return '';
  if (variants.length === 1) return variants[0];
  const prev = session.lastVariants[bucketKey];
  let idx = (typeof prev === 'number' ? prev + 1 : Math.floor(Math.random() * variants.length)) % variants.length;
  session.lastVariants[bucketKey] = idx;
  return variants[idx];
}

// Tìm các mẫu giày được nhắc đến trong tin nhắn
function findMentionedShoes(normText) {
  const matched = [];
  for (const shoe of PREDA_SHOE_CATALOG) {
    const allKeys = [normalizeVi(shoe.name), ...shoe.aliases.map(normalizeVi)];
    let bestLen = 0;
    for (const k of allKeys) {
      if (k.length < 3) continue;
      // Dùng ranh giới từ lỏng để tránh khớp nhầm chuỗi ngắn (vd "ja 1" trong "gia")
      const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(?:^|\\s)${escaped}(?:$|\\s|[.,!?])`);
      if (re.test(` ${normText} `) && k.length > bestLen) {
        bestLen = k.length;
      }
    }
    if (bestLen > 0) {
      matched.push({ shoe, score: bestLen });
    }
  }
  matched.sort((a, b) => b.score - a.score);
  // Lọc trùng (ví dụ cùng dòng Kobe 4/8 nếu khách gõ chung "kobe 8")
  return matched.map(m => m.shoe);
}

// Bắt chiều dài bàn chân theo cm (VD: "26.5cm", "26,5 cm", "chan 27 cm")
function extractFootLengthCm(normText) {
  const m = normText.match(/(?:^|\s)(2[3-9](?:[.,][0-9])?|30(?:[.,][0-5])?)\s*cm\b/);
  if (!m) return null;
  const val = parseFloat(m[1].replace(',', '.'));
  return Number.isFinite(val) ? val : null;
}

// Bắt ngân sách tối đa (VD: "dưới 2.5tr", "tầm 3 triệu", "2tr5", "3500k", "3.000.000")
function extractBudgetMax(normText) {
  // Dạng "2tr5" hoặc "2tr8"
  let m = normText.match(/\b([1-9])\s*(?:tr|trieu)\s*([1-9])\b/);
  if (m) return (parseInt(m[1], 10) + parseInt(m[2], 10) / 10) * 1000000;

  // Dạng "2.5tr", "2,5 triệu", "3tr"
  m = normText.match(/\b([1-9](?:[.,][0-9]+)?)\s*(?:tr|trieu|m)\b/);
  if (m) return parseFloat(m[1].replace(',', '.')) * 1000000;

  // Dạng "2500k"
  m = normText.match(/\b([1-9][0-9]{3})\s*k\b/);
  if (m) return parseInt(m[1], 10) * 1000;

  // Dạng "2.500.000"
  m = normText.match(/\b([1-9])[.,]([0-9]{3})[.,]000\b/);
  if (m) return parseInt(`${m[1]}${m[2]}000`, 10);

  return null;
}

// Trích xuất đặc điểm hồ sơ người chơi từ tin nhắn hiện tại
function extractProfileTraits(normText) {
  const traits = {};

  if (/\b(outdoor|ngoai troi|xi mang|be tong|san nhua|xdr|cay san|tuff)\b/.test(normText)) {
    traits.surface = 'outdoor';
  } else if (/\b(indoor|trong nha|san go)\b/.test(normText)) {
    traits.surface = 'indoor';
  }

  if (/\b(pg|sg|hau ve|dan bong|crossover|nhanh|nhe|linh hoat|slasher|nem 3|3 diem)\b/.test(normText)) {
    traits.position = 'guard';
  } else if (/\b(pf|c|trung phong|ti de|bat nhay|nang ky|can quet)\b/.test(normText)) {
    traits.position = 'big';
  } else if (/\b(sf|tien phong|canh|wing|toan nang|all around)\b/.test(normText)) {
    traits.position = 'wing';
  }

  if (/\b(be|be ngang|chan rong|chan to|mu cao|wide)\b/.test(normText)) {
    traits.footForm = 'wide';
  } else if (/\b(thon|om chan|chan nho|chan hep|narrow)\b/.test(normText)) {
    traits.footForm = 'narrow';
  }

  const budget = extractBudgetMax(normText);
  if (budget) traits.budgetMax = budget;

  if (/\bnike\b|\bkobe\b|\blebron\b|\bsabrina\b|\bja\b/.test(normText)) traits.brand = 'nike';
  else if (/\blining\b|\bli ning\b|\bwade\b|\bway of wade\b/.test(normText)) traits.brand = 'lining';
  else if (/\banta\b|\bkai\b|\bkt\b/.test(normText)) traits.brand = 'anta';
  else if (/\bjordan\b|\bluka\b|\btatum\b|\baj\b/.test(normText)) traits.brand = 'jordan';
  else if (/\badidas\b|\bdame\b|\btrae\b|\badizero\b/.test(normText)) traits.brand = 'adidas';
  else if (/\brigorer\b|\bar1\b/.test(normText)) traits.brand = 'rigorer';
  else if (/\b361\b|\bbig3\b/.test(normText)) traits.brand = '361';
  else if (/\bcurry\b|\bunder armour\b|\bua\b/.test(normText)) traits.brand = 'curry';

  return traits;
}

// 1. Trả lời khi khách để lại SĐT/Zalo
function handlePhoneNumber(normText, session) {
  const m = normText.match(/(?:^|\s)(0[35789][0-9]{8})(?:\s|$)/);
  if (!m) return null;
  const phone = m[1];
  return pickVariant(session, 'phone_captured', [
    `✅ Mình đã ghi nhận SĐT/Zalo **${phone}** của bạn rồi ạ! Nhân viên **Preda Kicks** sẽ nhắn Zalo kiểm tra kho size chuẩn và báo giá ưu đãi cho bạn trong ít phút nữa. Nếu cần gấp bạn có thể gọi thẳng **0833 050 777** nhé! 🏀`,
    `Tuyệt vời! Mình đã lưu số **${phone}** để đội ngũ **Preda Kicks** liên hệ qua Zalo gửi ảnh thật & giữ size cho bạn ngay nha 👟🔥 Trong lúc chờ, bạn muốn mình so sánh thêm đôi nào trên web không?`,
  ]);
}

// 2. Trả lời quy đổi size từ chiều dài bàn chân (cm)
function handleFootSizeCm(cm, normText, session) {
  const row =
    SIZE_CHART_CM.find(r => cm >= r.minCm && cm <= r.maxCm) ||
    (cm < SIZE_CHART_CM[0].minCm ? SIZE_CHART_CM[0] : SIZE_CHART_CM[SIZE_CHART_CM.length - 1]);

  const isWide = /\b(be|rong|mu cao|wide)\b/.test(normText) || session.footForm === 'wide';
  const intro = pickVariant(session, 'size_cm_intro', [
    `📏 Với chiều dài bàn chân **${cm} cm**, bảng quy đổi chuẩn giày bóng rổ tại **Preda Kicks** như sau:`,
    `👟 Chân dài **${cm} cm** thì chọn size cực dễ luôn baller ơi:`,
  ]);

  const lines = [
    intro,
    '',
    `- **Form chân thon / chuẩn:** Đi size **EU ${row.eu}** *(tương đương US ${row.us})*`,
    `- **Form chân bè ngang / mu cao:** Nên nhích lên **EU ${row.wideEu}** để không bị cấn mũi khi phanh gấp`,
  ];

  if (isWide) {
    lines.push(
      '',
      '---',
      '',
      `👉 Vì chân bạn **bè ngang**, mình khuyến nghị chốt **EU ${row.wideEu}** (đặc biệt nếu đi Nike Kobe / Sabrina); còn đi **Wade All City 12** hoặc **Jordan Luka 2** thì form rất thoáng, đi **EU ${row.eu} – ${row.wideEu}** đều rất êm!`
    );
  } else {
    lines.push(
      '',
      '---',
      '',
      '💡 Bạn cho mình biết thêm **form chân (thon hay bè)** và **tên đôi giày bạn thích** để mình kiểm tra luôn size đó có sẵn kho không nhé!'
    );
  }

  return lines.join('\n');
}

// 3. So sánh trực tiếp 2 mẫu giày (lấy cảm hứng từ GitHub sarthak-here/ecommerce-chatbot)
function handleCompareShoes(shoes, session) {
  const [a, b] = shoes;
  const intro = pickVariant(session, 'compare_intro', [
    `⚔️ **Đặt lên bàn cân: ${a.name} vs ${b.name}**`,
    `🏀 **So sánh nhanh 2 siêu phẩm: ${a.name} và ${b.name}**`,
  ]);

  const cheaper = a.priceVal <= b.priceVal ? a : b;
  const lines = [
    intro,
    '',
    '---',
    '',
    `**1. ${a.name}** — \`${a.priceDisplay}\` *(giá gốc ~~${a.priceOld}~~)*`,
    '',
    `- **Mặt sân:** ${a.surface === 'outdoor' ? 'Outdoor / Indoor' : 'Ưu tiên Indoor sàn gỗ'} *(${a.courtTag})*`,
    `- **Đệm:** ${a.cushion}`,
    `- **Độ bám:** ${a.traction}`,
    `- **Form & Vị trí:** ${a.fit} — ${a.positionLabel}`,
    '',
    '---',
    '',
    `**2. ${b.name}** — \`${b.priceDisplay}\` *(giá gốc ~~${b.priceOld}~~)*`,
    '',
    `- **Mặt sân:** ${b.surface === 'outdoor' ? 'Outdoor / Indoor' : 'Ưu tiên Indoor sàn gỗ'} *(${b.courtTag})*`,
    `- **Đệm:** ${b.cushion}`,
    `- **Độ bám:** ${b.traction}`,
    `- **Form & Vị trí:** ${b.fit} — ${b.positionLabel}`,
    '',
    '---',
    '',
    '🎯 **Chốt kèo nhanh:**',
    '',
    `- Muốn tối ưu ngân sách hơn → chọn **${cheaper.name}** (\`${cheaper.priceDisplay}\`).`,
    a.surface !== b.surface
      ? `- Cày sân xi măng ngoài trời nhiều → ưu tiên **${a.surface === 'outdoor' ? a.name : b.name}**; đánh sàn gỗ Indoor chuyên nghiệp → chọn **${a.surface === 'indoor' ? a.name : b.name}**.`
      : `- Chân bè ngang ưu tiên độ thoải mái → ${a.wideFriendly && !b.wideFriendly ? `chọn **${a.name}**` : b.wideFriendly && !a.wideFriendly ? `chọn **${b.name}**` : 'cả 2 đều khá dễ mang, chân bè nhích +0.5 size'}.`,
    '',
    '👉 Bạn đang mang size mấy để mình check sẵn kho chốt cho bạn luôn ạ?',
  ];
  return lines.join('\n');
}

// 4. Tra cứu chi tiết 1 mẫu giày cụ thể trong kho Preda Kicks
function handleSingleShoeLookup(shoe, normText, session) {
  const askPrice = /\b(gia|bao nhieu|nhieu tien|tien)\b/.test(normText);
  const askSize = /\b(size|co san|con hang|ton kho|chay hang|chan be|fit)\b/.test(normText);

  const header = pickVariant(session, `shoe_${shoe.id}`, [
    `👟 **${shoe.name}** — hiện đang có giá ưu đãi \`${shoe.priceDisplay}\` *(giá gốc ~~${shoe.priceOld}~~)*!`,
    `🔥 Mẫu **${shoe.name}** bên Preda Kicks đang cực hot — giá chỉ \`${shoe.priceDisplay}\` *(tiết kiệm so với giá gốc ~~${shoe.priceOld}~~)*!`,
    `🏀 Thông số chi tiết **${shoe.name}** (\`${shoe.priceDisplay}\`) tại Preda Kicks:`,
  ]);

  const lines = [
    header,
    '',
    `- **Mặt sân phù hợp:** ${shoe.surface === 'outdoor' ? 'Đánh ngon cả Outdoor (xi măng) lẫn Indoor' : 'Tối ưu nhất cho Indoor (sàn gỗ)'} — *${shoe.courtTag}*`,
    `- **Bộ đệm:** ${shoe.cushion}`,
    `- **Độ bám sân:** ${shoe.traction}`,
    `- **Form chân:** ${shoe.fit}`,
    `- **Hợp lối chơi:** ${shoe.positionLabel}`,
    `- **Size đang sẵn kho:** \`EU ${shoe.inStockSizes.join(', ')}\` *(các size khác nhận Pre-order bay Air 10–14 ngày)*`,
  ];

  if (askPrice) {
    lines.push(
      '',
      '---',
      '',
      `💳 **Thanh toán linh hoạt:** Chỉ cần cọc từ **30%** (~${Math.round((shoe.priceVal * 0.3) / 1000).toLocaleString('vi-VN')}.000₫) qua VietQR, freeship toàn quốc + tặng kèm vớ bóng rổ chính hãng!`
    );
  } else if (askSize) {
    lines.push(
      '',
      '---',
      '',
      `📏 Bạn đang đi size bao nhiêu (hoặc chân dài mấy cm)? Nhắn mình để mình chốt đúng size ${shoe.wideFriendly ? '(mẫu này khá thân thiện chân bè)' : '(chân bè nên nhích +0.5 size)'} nhé!`
    );
  } else {
    lines.push(
      '',
      '---',
      '',
      `👉 Bạn muốn mình kiểm tra size cho chân bạn, hay **so sánh ${shoe.name}** với một mẫu khác (VD: Wade All City 12 / Anta KAI 1 / Sabrina 2)?`
    );
  }

  return lines.join('\n');
}

// 5. Gợi ý thông minh bằng cách chấm điểm kho 30 mẫu thật theo hồ sơ + ngữ cảnh nhiều lượt
function handleProfileRecommendation(newTraits, session) {
  // Hợp nhất ngữ cảnh mới vào bộ nhớ phiên
  if (newTraits.surface) session.surface = newTraits.surface;
  if (newTraits.position) session.position = newTraits.position;
  if (newTraits.footForm) session.footForm = newTraits.footForm;
  if (newTraits.budgetMax) session.budgetMax = newTraits.budgetMax;
  if (newTraits.brand) session.brand = newTraits.brand;

  let candidates = [...PREDA_SHOE_CATALOG];

  // Lọc cứng theo hãng nếu khách hỏi đích danh 1 hãng
  if (newTraits.brand) {
    const byBrand = candidates.filter(s => s.brand === newTraits.brand);
    if (byBrand.length > 0) candidates = byBrand;
  }

  // Chấm điểm từng mẫu giày theo hồ sơ khách
  const scored = candidates.map(shoe => {
    let score = 0;
    if (session.surface && shoe.surface === session.surface) score += 4;
    if (session.footForm === 'wide' && shoe.wideFriendly) score += 3;
    if (session.footForm === 'narrow' && !shoe.wideFriendly) score += 1;

    if (session.position === 'guard' && (shoe.positions.includes('pg') || shoe.positions.includes('sg'))) score += 3;
    if (session.position === 'big' && (shoe.positions.includes('pf') || shoe.positions.includes('c'))) score += 3;
    if (session.position === 'wing' && shoe.positions.includes('sf')) score += 3;

    if (session.budgetMax) {
      if (shoe.priceVal <= session.budgetMax + 150000) score += 5;
      else if (shoe.priceVal <= session.budgetMax + 500000) score += 1;
      else score -= 4;
    }

    if ([1, 2, 5, 9, 14, 20, 24, 25].includes(shoe.id)) score += 0.8;
    if (shoe.dropType === 'hot' || shoe.dropType === 'deal') score += 0.4;
    return { shoe, score };
  });

  scored.sort((a, b) => b.score - a.score || a.shoe.id - b.shoe.id);
  const top3 = scored.slice(0, 3).map(x => x.shoe);

  // Tóm tắt các tiêu chí đã hiểu được
  const summaryParts = [];
  if (newTraits.brand) summaryParts.push(`hãng **${newTraits.brand.toUpperCase()}**`);
  if (session.surface) summaryParts.push(`sân **${session.surface === 'outdoor' ? 'Outdoor (bê tông/ngoài trời)' : 'Indoor (sàn gỗ)'}**`);
  if (session.position) {
    const posMap = { guard: 'hậu vệ tốc độ (PG/SG)', wing: 'tiền đạo cánh (SF)', big: 'tiền phong / trung phong (PF/C)' };
    summaryParts.push(`lối chơi **${posMap[session.position]}**`);
  }
  if (session.footForm) summaryParts.push(`form **${session.footForm === 'wide' ? 'chân bè ngang' : 'chân thon'}**`);
  if (session.budgetMax) summaryParts.push(`ngân sách quanh **${(session.budgetMax / 1000000).toFixed(1).replace('.0', '')} triệu**`);

  const intro = pickVariant(session, 'profile_rec_intro', [
    `🏀 Dựa trên nhu cầu ${summaryParts.join(', ')}, **Preda Kicks AI** lọc ra **Top 3 đôi hợp nhất** trong kho cho bạn:`,
    `🔥 Với tiêu chí ${summaryParts.join(', ')}, mình chọn ngay cho bạn **3 chiến hài sáng giá nhất** hiện tại:`,
    `👟 Chuẩn gu rồi baller! Xét theo ${summaryParts.join(', ')}, bạn xem ngay **3 mẫu đỉnh nhất** tại Preda Kicks nhé:`,
  ]);

  const lines = [intro];
  top3.forEach((s, i) => {
    lines.push(
      '',
      '---',
      '',
      `**${i + 1}. ${s.name}** — \`${s.priceDisplay}\``,
      '',
      `🏷️ *${s.courtTag}*`,
      '',
      `- **Đệm:** ${s.cushion}`,
      `- **Độ bám:** ${s.traction}`,
      `- **Form chân:** ${s.fit}`
    );
  });

  lines.push('', '---');

  if (session.footForm === 'wide') {
    lines.push('', '💡 **Tip cho chân bè:** Nếu chọn mẫu form ôm, bạn nhớ nhích **+0.5 size** để các pha dừng đột ngột không bị đau ngón út nhé!');
  }

  const missing = [];
  if (!session.surface) missing.push('mặt sân (Indoor/Outdoor)');
  if (!session.position) missing.push('vị trí thi đấu (PG/SG/SF/PF/C)');
  if (!session.footForm) missing.push('form bàn chân (thon hay bè)');
  if (!session.budgetMax) missing.push('ngân sách dự kiến');

  if (missing.length > 0 && missing.length <= 3) {
    lines.push('', `👉 Bạn bổ sung thêm **${missing.join(', ')}** (hoặc nhắn *"So sánh mẫu 1 với mẫu 2"*) để mình chốt gọn 1 đôi đẹp nhất nhé!`);
  } else {
    lines.push('', '👉 Bạn chấm được đôi nào trong 3 mẫu trên? Nhắn **tên đôi + size chân (hoặc cm)** để mình kiểm tra tồn kho và hỗ trợ đặt cọc 30% ngay nhé!');
  }

  return lines.join('\n');
}

// 6. Khớp Intent theo bộ PREDA_INTENTS (mô phỏng điểm khớp NLP intents.json)
function matchPredefinedIntent(normText, session) {
  let bestIntent = null;
  let bestScore = 0;

  for (const intent of PREDA_INTENTS) {
    if (!intent.patterns || intent.patterns.length === 0) continue;
    let score = 0;
    for (const pat of intent.patterns) {
      if (normText === pat) {
        score = Math.max(score, 100);
      } else if (normText.includes(pat)) {
        // Ưu tiên cụm từ dài khớp chính xác hơn
        score = Math.max(score, 10 + pat.length);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIntent = intent;
    }
  }

  if (bestIntent && bestScore >= 12) {
    return pickVariant(session, `intent_${bestIntent.tag}`, bestIntent.responses);
  }
  return null;
}

// Bộ định tuyến hội thoại chính
export function buildPredaReply(inputRaw, sessionId = 'default') {
  const session = getSession(sessionId);
  const normText = normalizeVi(inputRaw);

  if (!normText) {
    const greet = PREDA_INTENTS.find(i => i.tag === 'greeting');
    return pickVariant(session, 'intent_greeting', greet.responses);
  }

  // Ưu tiên 1: Khách để lại SĐT/Zalo
  const phoneReply = handlePhoneNumber(normText, session);
  if (phoneReply) return phoneReply;

  // Ưu tiên 2: Khách gửi chiều dài chân (cm) -> tính size chính xác
  const footCm = extractFootLengthCm(normText);
  if (footCm) return handleFootSizeCm(footCm, normText, session);

  // Ưu tiên 3: Khách nhắc đích danh 1 hoặc 2 mẫu giày trong kho 30 mẫu
  const mentionedShoes = findMentionedShoes(normText);
  if (mentionedShoes.length >= 2 && /\b(so sanh|vs|hay|hoac|hon|nen chon|nen mua)\b/.test(normText)) {
    return handleCompareShoes(mentionedShoes.slice(0, 2), session);
  }
  if (mentionedShoes.length >= 1) {
    // Nếu khách nhắc 2 đôi bất kỳ dù không gõ chữ "so sánh", vẫn so sánh nếu tên khác dòng
    if (mentionedShoes.length >= 2 && mentionedShoes[0].id !== mentionedShoes[1].id && mentionedShoes[0].player !== mentionedShoes[1].player) {
      return handleCompareShoes(mentionedShoes.slice(0, 2), session);
    }
    return handleSingleShoeLookup(mentionedShoes[0], normText, session);
  }

  // Ưu tiên 4: Intent chính sách / dịch vụ đặc thù (bao check, đặt cọc, ship, đổi size, bảo quản, khuyến mãi, đau gối, sinh viên, liên hệ...)
  const priorityTags = new Set([
    'authentic_legit',
    'order_payment_deposit',
    'shipping_delivery',
    'return_exchange',
    'order_tracking',
    'shoe_care',
    'promo_gift',
    'ankle_knee_injury',
    'contact_human',
    'basketball_joke_smalltalk',
    'bot_identity',
    'thanks',
    'farewell',
  ]);

  // Kiểm tra các intent dịch vụ/chính sách trước nếu khớp rõ ràng
  let topServiceIntent = null;
  let topServiceScore = 0;
  for (const intent of PREDA_INTENTS) {
    if (!priorityTags.has(intent.tag)) continue;
    for (const pat of intent.patterns) {
      if (normText.includes(pat)) {
        const sc = 10 + pat.length;
        if (sc > topServiceScore) {
          topServiceScore = sc;
          topServiceIntent = intent;
        }
      }
    }
  }
  if (topServiceIntent && topServiceScore >= 14) {
    return pickVariant(session, `intent_${topServiceIntent.tag}`, topServiceIntent.responses);
  }

  // Ưu tiên 5: Tư vấn lọc kho 30 giày theo hồ sơ (mặt sân / vị trí / form chân / ngân sách / hãng)
  const newTraits = extractProfileTraits(normText);
  const traitCount = Object.keys(newTraits).length;
  if (traitCount > 0) {
    // Nếu khách chỉ hỏi duy nhất "chân bè" mà không nói thêm mặt sân/ngân sách -> dùng cẩm nang chân bè chuyên sâu
    if (traitCount === 1 && newTraits.footForm === 'wide' && !session.surface && !session.budgetMax) {
      session.footForm = 'wide';
      const wideIntent = PREDA_INTENTS.find(i => i.tag === 'wide_foot_guide');
      return pickVariant(session, 'intent_wide_foot_guide', wideIntent.responses);
    }
    return handleProfileRecommendation(newTraits, session);
  }

  // Ưu tiên 6: Các intent tổng quát còn lại (chào hỏi, xem danh mục, tư vấn size chung, học sinh/sinh viên...)
  const matchedIntentReply = matchPredefinedIntent(normText, session);
  if (matchedIntentReply) return matchedIntentReply;

  // Fallback đa biến thể thông minh
  const fallback = PREDA_INTENTS.find(i => i.tag === 'fallback_smart');
  return pickVariant(session, 'intent_fallback_smart', fallback.responses);
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const action = req.query?.action || req.body?.action || 'sendMessage';

  if (action === 'loadPreviousSession') {
    return res.status(200).json({ data: [] });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  body = body || {};

  const chatInput = String(body.chatInput || body.message || '').trim();
  const sessionId = body.sessionId || 'default';
  const session = getSession(sessionId);

  if (chatInput) {
    const geminiResult = await callGeminiResponder(chatInput, session);
    if (geminiResult?.text) {
      res.setHeader('X-Preda-Chat-Engine', `gemini:${geminiResult.model}`);
      return res.status(200).json({ output: geminiResult.text });
    }
  }

  const output = buildPredaReply(chatInput, sessionId);
  res.setHeader('X-Preda-Chat-Engine', 'fallback-rules');
  return res.status(200).json({ output });
}
