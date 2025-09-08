#!/usr/bin/env node

// Test script to verify chat streaming functionality
const http = require('http');
const https = require('https');

const testMessages = [
  { role: 'user', content: 'Hello! Can you tell me a short story about AI?' }
];

const postData = JSON.stringify({ messages: testMessages });

const options = {
  hostname: 'localhost',
  port: 3000,
  path: '/api/chat-streaming',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'text/event-stream',
    'Content-Length': Buffer.byteLength(postData)
  }
};

console.log('🧪 Testing chat streaming functionality...');
console.log('📤 Sending request:', JSON.stringify(testMessages, null, 2));

const req = http.request(options, (res) => {
  console.log(`📥 Response status: ${res.statusCode}`);
  console.log(`📥 Response headers:`, res.headers);

  if (res.statusCode !== 200) {
    console.error('❌ Request failed with status:', res.statusCode);
    let errorData = '';
    res.on('data', chunk => errorData += chunk);
    res.on('end', () => {
      console.error('❌ Error response:', errorData);
      process.exit(1);
    });
    return;
  }

  let buffer = '';
  let chunkCount = 0;
  let receivedText = '';

  res.setEncoding('utf8');

  res.on('data', (chunk) => {
    chunkCount++;
    buffer += chunk;
    console.log(`📨 Chunk ${chunkCount}: "${chunk}"`);

    // Process complete SSE blocks
    let sepIndex;
    while ((sepIndex = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, sepIndex);
      buffer = buffer.slice(sepIndex + 2);

      if (block.trim()) {
        console.log(`🎯 Processing SSE block: "${block}"`);

        const lines = block.split('\n');
        let eventType = null;
        let data = null;

        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventType = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            data = line.slice(5).trim();
          }
        }

        if (data) {
          if (data === '[DONE]') {
            console.log('✅ Stream completed with [DONE] marker');
          } else if (eventType === 'usage') {
            console.log('📊 Usage data received:', data);
          } else if (eventType === 'start') {
            console.log('🚀 Stream started:', data);
          } else if (eventType === 'error') {
            console.error('❌ Stream error:', data);
          } else {
            // Regular text content
            receivedText += data;
            console.log(`📝 Text chunk: "${data}"`);
          }
        }
      }
    }
  });

  res.on('end', () => {
    console.log('🏁 Stream ended');
    console.log('📋 Complete received text:', receivedText);

    if (receivedText.length > 0) {
      console.log('✅ SUCCESS: Streaming chat is working!');
    } else {
      console.log('❌ FAILURE: No text content received');
    }
  });

  res.on('error', (err) => {
    console.error('❌ Response error:', err);
  });
});

req.on('error', (err) => {
  if (err.code === 'ECONNREFUSED') {
    console.error('❌ Connection refused. Is the Next.js server running on localhost:3000?');
    console.log('💡 Start the server with: npm run dev');
  } else {
    console.error('❌ Request error:', err);
  }
  process.exit(1);
});

// Set a timeout
req.setTimeout(30000, () => {
  console.error('❌ Request timed out');
  req.destroy();
  process.exit(1);
});

req.write(postData);
req.end();
