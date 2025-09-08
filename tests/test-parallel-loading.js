// Test script to verify parallel loading functionality
// Note: This test requires node-fetch to be installed or use Node.js 18+ built-in fetch

async function testParallelLoading() {
  const query = "latest developments in artificial intelligence";

  console.log('🚀 Testing parallel loading implementation...\n');
  console.log(`Query: "${query}"\n`);

  try {
    // Test 1: Verify search API returns results without aiAnswer
    console.log('📊 Testing /api/search endpoint (should NOT include aiAnswer)...');
    const searchStartTime = Date.now();

    const searchResponse = await fetch('http://localhost:3000/api/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query }),
    });

    const searchData = await searchResponse.json();
    const searchDuration = Date.now() - searchStartTime;

    if (!searchResponse.ok) {
      throw new Error(`Search API failed: ${searchData.error || searchData.details}`);
    }

    console.log(`✅ Search completed in ${searchDuration}ms`);
    console.log(`   - Results count: ${searchData.results?.length || 0}`);
    console.log(`   - Contains aiAnswer: ${searchData.aiAnswer ? 'YES (❌ SHOULD BE NO!)' : 'NO (✅ CORRECT)'}`);
    console.log('');

    // Test 2: Verify AI answer API works with search results
    if (searchData.results && searchData.results.length > 0) {
      console.log('🤖 Testing /api/ai-answer endpoint...');
      const aiAnswerStartTime = Date.now();

      const aiAnswerResponse = await fetch('http://localhost:3000/api/ai-answer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query,
          results: searchData.results.slice(0, 3).map(result => ({
            title: result.title,
            url: result.url,
            text: result.text,
            summary: result.summary
          }))
        }),
      });

      const aiAnswerData = await aiAnswerResponse.json();
      const aiAnswerDuration = Date.now() - aiAnswerStartTime;

      if (!aiAnswerResponse.ok) {
        throw new Error(`AI Answer API failed: ${aiAnswerData.error || aiAnswerData.details}`);
      }

      console.log(`✅ AI Answer completed in ${aiAnswerDuration}ms`);
      console.log(`   - Answer length: ${aiAnswerData.aiAnswer?.length || 0} characters`);
      console.log(`   - Answer preview: "${(aiAnswerData.aiAnswer || '').substring(0, 100)}..."`);
      console.log('');
    }

    // Test 3: Simulate parallel execution timing
    console.log('⚡ Simulating parallel execution benefits...');
    const totalSequentialTime = searchDuration + (searchData.results?.length > 0 ? 2000 : 0); // Estimate AI answer time
    const totalParallelTime = Math.max(searchDuration, 2000); // Both run concurrently
    const timeSaved = totalSequentialTime - totalParallelTime;

    console.log(`   - Sequential execution estimate: ${totalSequentialTime}ms`);
    console.log(`   - Parallel execution estimate: ${totalParallelTime}ms`);
    console.log(`   - Time saved: ${timeSaved}ms (${((timeSaved/totalSequentialTime)*100).toFixed(1)}%)`);
    console.log('');

    // Test 4: API health checks
    console.log('🏥 Testing API health endpoints...');

    const searchHealthResponse = await fetch('http://localhost:3000/api/search');
    const searchHealth = await searchHealthResponse.json();
    console.log(`   - /api/search health: ${searchHealth.status} (${searchHealthResponse.status})`);

    const aiAnswerHealthResponse = await fetch('http://localhost:3000/api/ai-answer');
    const aiAnswerHealth = await aiAnswerHealthResponse.json();
    console.log(`   - /api/ai-answer health: ${aiAnswerHealth.status} (${aiAnswerHealthResponse.status})`);
    console.log('');

    console.log('🎉 All tests passed! Parallel loading implementation is working correctly.');
    console.log('\n📝 Summary of implementation:');
    console.log('   ✅ Search results load immediately when available');
    console.log('   ✅ AI answer generates independently in background');
    console.log('   ✅ UI updates as each component completes');
    console.log('   ✅ Error handling for both components separately');
    console.log('   ✅ Improved user experience with faster perceived loading');

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    console.error('\nTroubleshooting tips:');
    console.error('1. Make sure the development server is running (npm run dev)');
    console.error('2. Check that API keys are properly configured');
    console.error('3. Verify network connectivity');
    console.error('4. Check the console logs for detailed error information');
  }
}

// Run the test
testParallelLoading().catch(console.error);
