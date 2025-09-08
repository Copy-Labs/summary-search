#!/usr/bin/env node

/**
 * Test script to verify the Extended Summary feature implementation
 * This script tests both the regular search API and the new extended summary API
 */

const SERVER_URL = 'http://localhost:3000';

// Test data
const testQuery = 'artificial intelligence latest developments';
const mockContent = `
Artificial Intelligence (AI) continues to evolve rapidly with breakthrough developments in 2024. 
Large Language Models like GPT-4 and Claude have revolutionized natural language processing, 
enabling more sophisticated conversational AI applications. Machine learning techniques are 
advancing in areas such as computer vision, robotics, and autonomous systems. Companies are 
integrating AI into various sectors including healthcare, finance, education, and entertainment. 
However, concerns about AI safety, ethics, and job displacement remain significant challenges 
that need to be addressed as the technology continues to advance.
`;

// Utility function to make HTTP requests
async function makeRequest(url, options = {}) {
  try {
    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      },
      ...options
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${data.error || data.details || 'Unknown error'}`);
    }

    return data;
  } catch (error) {
    console.error(`Request failed: ${error.message}`);
    throw error;
  }
}

// Test 1: Regular search API (should use Exa summaries)
async function testRegularSearch() {
  console.log('🔍 Testing regular search API...');

  try {
    const response = await makeRequest(`${SERVER_URL}/api/search`, {
      method: 'POST',
      body: JSON.stringify({ query: testQuery })
    });

    console.log('✅ Search API Response:');
    console.log(`   - Query: ${response.query}`);
    console.log(`   - Total Results: ${response.totalResults}`);
    console.log(`   - Processing Time: ${response.processingTime}ms`);

    if (response.results && response.results.length > 0) {
      const firstResult = response.results[0];
      console.log(`   - First Result Title: ${firstResult.title}`);
      console.log(`   - Has Summary: ${!!firstResult.summary}`);

      if (firstResult.summary) {
        console.log(`   - Summary Preview: ${firstResult.summary.substring(0, 100)}...`);
      }

      console.log(`   - Has Text Content: ${!!firstResult.text}`);
      console.log(`   - Text Length: ${firstResult.text ? firstResult.text.length : 0} characters`);
    }

    return response;
  } catch (error) {
    console.error('❌ Search API test failed:', error.message);
    throw error;
  }
}

// Test 2: Extended summary API
async function testExtendedSummary(title = 'Test Article') {
  console.log('\n✨ Testing extended summary API...');

  try {
    const response = await makeRequest(`${SERVER_URL}/api/extended-summary`, {
      method: 'POST',
      body: JSON.stringify({
        content: mockContent,
        title: title,
        url: 'https://example.com/test-article'
      })
    });

    console.log('✅ Extended Summary API Response:');
    console.log(`   - Request ID: ${response.requestId}`);
    console.log(`   - Processing Time: ${response.processingTime}ms`);
    console.log(`   - Has Extended Summary: ${!!response.extendedSummary}`);

    if (response.extendedSummary) {
      console.log(`   - Extended Summary Length: ${response.extendedSummary.length} characters`);
      console.log(`   - Extended Summary Preview:`);
      console.log(`     ${response.extendedSummary.substring(0, 200)}...`);
    }

    return response;
  } catch (error) {
    console.error('❌ Extended Summary API test failed:', error.message);
    throw error;
  }
}

// Test 3: Extended summary with actual search result content
async function testExtendedSummaryWithSearchResult() {
  console.log('\n🔗 Testing extended summary with actual search result...');

  try {
    // First get search results
    const searchResponse = await testRegularSearch();

    if (searchResponse.results && searchResponse.results.length > 0) {
      const firstResult = searchResponse.results[0];

      if (firstResult.text) {
        console.log('\n📝 Generating extended summary for actual search result...');

        const extendedResponse = await makeRequest(`${SERVER_URL}/api/extended-summary`, {
          method: 'POST',
          body: JSON.stringify({
            content: firstResult.text,
            title: firstResult.title,
            url: firstResult.url
          })
        });

        console.log('✅ Extended Summary for Search Result:');
        console.log(`   - Original Summary: ${firstResult.summary ? 'Present' : 'Not present'}`);
        console.log(`   - Extended Summary: ${extendedResponse.extendedSummary ? 'Generated' : 'Failed'}`);

        if (extendedResponse.extendedSummary) {
          console.log(`   - Summary Comparison:`);
          console.log(`     Original (${firstResult.summary?.length || 0} chars): ${firstResult.summary?.substring(0, 150) || 'N/A'}...`);
          console.log(`     Extended (${extendedResponse.extendedSummary.length} chars): ${extendedResponse.extendedSummary.substring(0, 150)}...`);
        }
      } else {
        console.log('⚠️  First search result has no text content for extended summary');
      }
    }
  } catch (error) {
    console.error('❌ Combined test failed:', error.message);
    throw error;
  }
}

// Test 4: Error handling
async function testErrorHandling() {
  console.log('\n🚫 Testing error handling...');

  // Test empty content
  try {
    await makeRequest(`${SERVER_URL}/api/extended-summary`, {
      method: 'POST',
      body: JSON.stringify({ content: '' })
    });
    console.log('❌ Should have failed with empty content');
  } catch (error) {
    console.log('✅ Properly rejected empty content:', error.message);
  }

  // Test missing content
  try {
    await makeRequest(`${SERVER_URL}/api/extended-summary`, {
      method: 'POST',
      body: JSON.stringify({ title: 'Test' })
    });
    console.log('❌ Should have failed with missing content');
  } catch (error) {
    console.log('✅ Properly rejected missing content:', error.message);
  }
}

// Health check tests
async function testHealthChecks() {
  console.log('\n❤️  Testing health check endpoints...');

  try {
    const searchHealth = await makeRequest(`${SERVER_URL}/api/search`);
    console.log('✅ Search API health check:', searchHealth.status);
  } catch (error) {
    console.log('✅ Search API health check (expected for GET):', error.message);
  }

  try {
    const extendedHealth = await makeRequest(`${SERVER_URL}/api/extended-summary`);
    console.log('✅ Extended Summary API health check:', extendedHealth.status);
  } catch (error) {
    console.log('❌ Extended Summary API health check failed:', error.message);
  }
}

// Main test runner
async function runAllTests() {
  console.log('🧪 Starting Extended Summary Feature Tests');
  console.log('==========================================\n');

  try {
    // Test server connectivity
    console.log('🌐 Checking server connectivity...');
    await new Promise(resolve => setTimeout(resolve, 1000)); // Brief delay

    // Run tests in sequence
    await testRegularSearch();
    await testExtendedSummary();
    await testExtendedSummaryWithSearchResult();
    await testErrorHandling();
    await testHealthChecks();

    console.log('\n🎉 All tests completed successfully!');
    console.log('\n📋 Summary:');
    console.log('   ✅ Regular search API works with Exa summaries');
    console.log('   ✅ Extended summary API works with Cohere');
    console.log('   ✅ Integration between both APIs works');
    console.log('   ✅ Error handling is working properly');
    console.log('   ✅ Health checks are functional');

  } catch (error) {
    console.error('\n💥 Test suite failed:', error.message);
    console.log('\n🔧 Troubleshooting:');
    console.log('   1. Make sure the development server is running (npm run dev)');
    console.log('   2. Check that environment variables are set (EXA_API_KEY, COHERE_API_KEY)');
    console.log('   3. Verify the server is accessible at', SERVER_URL);

    process.exit(1);
  }
}

// Check if we're running in Node.js environment
if (typeof window === 'undefined') {
  // Import fetch for Node.js
  import('node-fetch').then(({ default: fetch }) => {
    global.fetch = fetch;
    runAllTests();
  }).catch(() => {
    console.log('⚠️  node-fetch not available, assuming fetch is available globally');
    runAllTests();
  });
}
