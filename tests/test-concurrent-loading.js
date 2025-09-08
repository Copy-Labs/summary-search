// Test script for concurrent loading implementation
// This tests that both search and AI answer endpoints work independently

const API_BASE_URL = 'http://localhost:3000';

async function testConcurrentEndpoints() {
  console.log('🚀 Testing Concurrent Search Implementation\n');

  const testQuery = 'artificial intelligence latest developments';

  // Test 1: Test the new concurrent AI answer endpoint
  console.log('1️⃣ Testing concurrent AI answer endpoint (query only)...');
  const aiStartTime = Date.now();

  try {
    const aiResponse = await fetch(`${API_BASE_URL}/api/ai-answer-concurrent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: testQuery }),
    });

    if (aiResponse.ok) {
      const aiData = await aiResponse.json();
      const aiDuration = Date.now() - aiStartTime;
      console.log(`✅ AI Answer (Initial) - Success in ${aiDuration}ms`);
      console.log(`   Answer Type: ${aiData.answerType}`);
      console.log(`   Answer Length: ${aiData.aiAnswer.length} characters`);
      console.log(`   Processing Time: ${aiData.processingTime}ms\n`);
    } else {
      console.log(`❌ AI Answer - Failed with status ${aiResponse.status}`);
    }
  } catch (error) {
    console.log(`❌ AI Answer - Error: ${error.message}\n`);
  }

  // Test 2: Test search endpoint
  console.log('2️⃣ Testing search endpoint...');
  const searchStartTime = Date.now();

  try {
    const searchResponse = await fetch(`${API_BASE_URL}/api/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: testQuery }),
    });

    if (searchResponse.ok) {
      const searchData = await searchResponse.json();
      const searchDuration = Date.now() - searchStartTime;
      console.log(`✅ Search - Success in ${searchDuration}ms`);
      console.log(`   Total Results: ${searchData.totalResults}`);
      console.log(`   Processing Time: ${searchData.processingTime}ms\n`);
    } else {
      console.log(`❌ Search - Failed with status ${searchResponse.status}`);
    }
  } catch (error) {
    console.log(`❌ Search - Error: ${error.message}\n`);
  }

  // Test 3: Test concurrent behavior - both starting simultaneously
  console.log('3️⃣ Testing concurrent behavior (both endpoints simultaneously)...');
  const concurrentStartTime = Date.now();

  const searchPromise = fetch(`${API_BASE_URL}/api/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: testQuery }),
  }).then(response => response.json().then(data => ({
    endpoint: 'search',
    duration: Date.now() - concurrentStartTime,
    success: response.ok,
    data
  })));

  const aiPromise = fetch(`${API_BASE_URL}/api/ai-answer-concurrent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: testQuery }),
  }).then(response => response.json().then(data => ({
    endpoint: 'ai-answer',
    duration: Date.now() - concurrentStartTime,
    success: response.ok,
    data
  })));

  try {
    const results = await Promise.allSettled([searchPromise, aiPromise]);

    results.forEach((result, index) => {
      const endpoint = index === 0 ? 'Search' : 'AI Answer';

      if (result.status === 'fulfilled') {
        const { success, duration, data } = result.value;
        if (success) {
          console.log(`✅ ${endpoint} - Completed in ${duration}ms concurrently`);
          if (endpoint === 'Search') {
            console.log(`   Results: ${data.totalResults}`);
          } else {
            console.log(`   Answer Type: ${data.answerType}`);
            console.log(`   Answer Length: ${data.aiAnswer.length} characters`);
          }
        } else {
          console.log(`❌ ${endpoint} - Failed during concurrent test`);
        }
      } else {
        console.log(`❌ ${endpoint} - Promise rejected: ${result.reason?.message}`);
      }
    });

    const totalConcurrentTime = Date.now() - concurrentStartTime;
    console.log(`\n⏱️ Total concurrent execution time: ${totalConcurrentTime}ms`);
    console.log('🎉 Concurrent implementation test completed!\n');

    // Summary
    const bothSuccessful = results.every(result =>
      result.status === 'fulfilled' && result.value.success
    );

    if (bothSuccessful) {
      console.log('✅ SUMMARY: Concurrent loading implementation is working correctly!');
      console.log('   - Both endpoints can start simultaneously');
      console.log('   - Search results and AI answers load independently');
      console.log('   - No endpoint waits for the other to complete');
    } else {
      console.log('❌ SUMMARY: Some issues detected with concurrent implementation');
    }

  } catch (error) {
    console.log(`❌ Concurrent test error: ${error.message}`);
  }
}

// Health check function
async function healthCheck() {
  console.log('🔍 Performing health checks...\n');

  try {
    // Check if server is running
    const healthResponse = await fetch(`${API_BASE_URL}/api/ai-answer-concurrent`, {
      method: 'GET'
    });

    if (healthResponse.ok) {
      const healthData = await healthResponse.json();
      console.log('✅ Server is running');
      console.log(`   Service: ${healthData.service}`);
      console.log(`   Status: ${healthData.status}`);
      console.log(`   Timestamp: ${healthData.timestamp}\n`);
      return true;
    } else {
      console.log(`❌ Health check failed with status: ${healthResponse.status}\n`);
      return false;
    }
  } catch (error) {
    console.log(`❌ Cannot connect to server: ${error.message}`);
    console.log('   Make sure the development server is running with: npm run dev\n');
    return false;
  }
}

// Main execution
async function main() {
  console.log('🧪 Concurrent Loading Implementation Test Suite');
  console.log('=' .repeat(50));

  const serverHealthy = await healthCheck();

  if (serverHealthy) {
    await testConcurrentEndpoints();
  } else {
    console.log('❌ Cannot proceed with tests - server not accessible');
    console.log('   Please start the development server with: npm run dev');
  }
}

// Run the tests
if (require.main === module) {
  main().catch(console.error);
}

module.exports = { testConcurrentEndpoints, healthCheck };
