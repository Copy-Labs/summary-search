#!/usr/bin/env node

/**
 * Test script to verify AI answer functionality
 * This script tests the search API to ensure it returns AI-generated answers
 */

const testQueries = [
  "What is artificial intelligence?",
  "Climate change effects",
  "How does blockchain work?"
];

async function testSearchAPI(query) {
  console.log(`\n🔍 Testing query: "${query}"`);

  try {
    const response = await fetch('http://localhost:3000/api/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query }),
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();

    console.log(`✅ Search completed successfully`);
    console.log(`   - Results: ${data.totalResults}`);
    console.log(`   - Processing time: ${(data.processingTime / 1000).toFixed(2)}s`);
    console.log(`   - AI Answer: ${data.aiAnswer ? '✅ Generated' : '❌ Missing'}`);

    if (data.aiAnswer) {
      console.log(`   - AI Answer length: ${data.aiAnswer.length} characters`);
      console.log(`   - AI Answer preview: ${data.aiAnswer.substring(0, 100)}...`);
    }

    return { success: true, data };
  } catch (error) {
    console.log(`❌ Test failed: ${error.message}`);
    return { success: false, error };
  }
}

async function runTests() {
  console.log('🚀 Starting AI Answer Functionality Tests\n');
  console.log('Make sure the development server is running (npm run dev)\n');

  const results = [];

  for (const query of testQueries) {
    const result = await testSearchAPI(query);
    results.push({ query, ...result });

    // Wait between requests to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 2000));
  }

  console.log('\n📊 Test Summary:');
  console.log('================');

  const successCount = results.filter(r => r.success).length;
  const aiAnswerCount = results.filter(r => r.success && r.data?.aiAnswer).length;

  console.log(`Total tests: ${results.length}`);
  console.log(`Successful: ${successCount}`);
  console.log(`AI Answers generated: ${aiAnswerCount}`);

  if (aiAnswerCount === testQueries.length) {
    console.log('\n🎉 All tests passed! AI answer functionality is working correctly.');
  } else {
    console.log('\n⚠️  Some tests failed or AI answers were not generated.');
    console.log('Please check the server logs and ensure environment variables are set correctly.');
  }

  console.log('\n🔧 Environment Check:');
  console.log(`COHERE_API_KEY: ${process.env.COHERE_API_KEY ? '✅ Set' : '❌ Missing'}`);
  console.log(`EXA_API_KEY: ${process.env.EXA_API_KEY ? '✅ Set' : '❌ Missing'}`);
}

// Run the tests
runTests().catch(console.error);
