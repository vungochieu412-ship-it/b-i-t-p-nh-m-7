import handler from '../api/send-invoice.js';

// Mock request & response for Vercel Serverless Function testing
async function runTest() {
  console.log('🧪 Đang kiểm thử Vercel Serverless Function: api/send-invoice.js...');

  const mockReq = {
    method: 'POST',
    body: {
      orderCode: 'PK-TEST-888',
      fullName: 'Trần Văn Nam',
      email: 'nam.tran@gmail.com',
      phone: '0987654321',
      shoeName: "Anta KAI 1 'Artist on Court'",
      size: '43 EUR',
      priceDisplay: '2.850.000₫',
      depositDisplay: '855.000₫',
      depositRateDisplay: '30%',
      remainingDisplay: '1.995.000₫',
      address: 'Phố đi bộ Nguyễn Huệ, Quận 1',
      city: 'TP. Hồ Chí Minh',
      etaString: '10 - 14 ngày (Bay Air nguyên hộp)'
    }
  };

  let statusCode = 200;
  let headers = {};
  let responseData = null;

  const mockRes = {
    setHeader: (key, val) => { headers[key] = val; },
    status: (code) => {
      statusCode = code;
      return mockRes;
    },
    json: (data) => {
      responseData = data;
      return mockRes;
    },
    end: () => mockRes
  };

  await handler(mockReq, mockRes);

  console.log(`\nHTTP Status: ${statusCode}`);
  console.log('Response:', JSON.stringify(responseData, null, 2));

  if (statusCode === 200 && responseData && responseData.success) {
    console.log('\n✅ KIỂM THỬ THÀNH CÔNG: Vercel Serverless Function hoạt động hoàn hảo!');
  } else {
    console.error('\n❌ KIỂM THỬ THẤT BẠI!');
    process.exit(1);
  }
}

runTest();

