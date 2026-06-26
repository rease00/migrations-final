#!/usr/bin/env node
/**
 * Model Benchmark Script for OpenCode Models
 * Tests: Latency, Throughput (tokens/sec), Quality, Tool Calling
 * Models: DeepSeek V4 Flash Free, MiMo V2.5 Free, MiniMax M3 Free, Qwen3.6 Plus Free
 */

const MODELS = [
  { id: 'deepseek-v4-flash-free', name: 'DeepSeek V4 Flash Free', maxOutput: 232768 },
  { id: 'mimo-v2.5-free', name: 'MiMo V2.5 Free', maxOutput: 30768 },
  { id: 'minimax-m3-free', name: 'MiniMax M3 Free', maxOutput: 132768 },
  { id: 'qwen3.6-plus-free', name: 'Qwen3.6 Plus Free', maxOutput: 132768 },
];

const API_URL = 'https://opencode.ai/zen/v1/chat/completions';

// Test prompts
const TESTS = {
  // Latency test - short prompt
  latency: {
    name: 'Latency (Short Response)',
    prompt: 'Say "Hello" in one word.',
    maxTokens: 10,
  },
  // Throughput test - medium prompt
  throughput: {
    name: 'Throughput (Medium Response)',
    prompt: 'Explain what a REST API is in 3 paragraphs.',
    maxTokens: 500,
  },
  // Quality test - complex reasoning
  quality: {
    name: 'Quality (Complex Reasoning)',
    prompt: 'Solve this step by step: If a train travels 120 km in 2 hours, then 180 km in 3 hours, what is its average speed for the entire journey? Show your work.',
    maxTokens: 1000,
  },
  // Tool calling test
  toolCalling: {
    name: 'Tool Calling',
    prompt: 'What is the weather in Tokyo?',
    tools: [
      {
        type: 'function',
        function: {
          name: 'get_weather',
          description: 'Get the current weather for a location',
          parameters: {
            type: 'object',
            properties: {
              location: { type: 'string', description: 'City name' },
              unit: { type: 'string', enum: ['celsius', 'fahrenheit'] },
            },
            required: ['location'],
          },
        },
      },
    ],
    maxTokens: 200,
  },
  // Coding test
  coding: {
    name: 'Coding (JavaScript)',
    prompt: 'Write a JavaScript function that takes an array of numbers and returns the average. Include error handling.',
    maxTokens: 500,
  },
  // Multilingual test
  multilingual: {
    name: 'Multilingual',
    prompt: 'Translate "Hello, how are you?" to French, Spanish, and Japanese.',
    maxTokens: 200,
  },
};

// Get API key from environment or settings
function getApiKey() {
  // Try environment variable first
  if (process.env.OPENCODE_API_KEY) {
    return process.env.OPENCODE_API_KEY;
  }
  
  // Try to read from VS Code settings
  const fs = require('fs');
  const path = require('path');
  const os = require('os');
  
  const settingsPath = path.join(
    os.homedir(),
    'AppData',
    'Roaming',
    'Code',
    'User',
    'chatLanguageModels.json'
  );
  
  try {
    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    const opencode = settings.find(p => p.name === 'opencode');
    if (opencode && opencode.apiKey) {
      // Handle VS Code secret reference
      if (opencode.apiKey.startsWith('${input:')) {
        console.error('⚠️  API key is a VS Code secret reference. Set OPENCODE_API_KEY environment variable.');
        console.error('   You can find the key in VS Code Settings > Extensions > OpenCode');
        process.exit(1);
      }
      return opencode.apiKey;
    }
  } catch (e) {
    // Ignore errors
  }
  
  return null;
}

// Make API call
async function callModel(model, test, apiKey) {
  const startTime = performance.now();
  
  const body = {
    model: model.id,
    messages: [{ role: 'user', content: test.prompt }],
    max_tokens: test.maxTokens,
    temperature: 0.7,
  };
  
  if (test.tools) {
    body.tools = test.tools;
    body.tool_choice = 'auto';
  }
  
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });
    
    const endTime = performance.now();
    const latency = endTime - startTime;
    
    if (!response.ok) {
      const error = await response.text();
      return {
        success: false,
        error: `HTTP ${response.status}: ${error}`,
        latency,
      };
    }
    
    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '';
    const toolCalls = data.choices?.[0]?.message?.tool_calls || [];
    const usage = data.usage || {};
    
    // Calculate tokens per second
    const outputTokens = usage.completion_tokens || content.split(/\s+/).length;
    const tokensPerSec = outputTokens / (latency / 1000);
    
    return {
      success: true,
      content,
      toolCalls,
      usage,
      latency,
      tokensPerSec,
      outputTokens,
    };
  } catch (error) {
    const endTime = performance.now();
    return {
      success: false,
      error: error.message,
      latency: endTime - startTime,
    };
  }
}

// Run benchmark
async function runBenchmark() {
  const apiKey = getApiKey();
  if (!apiKey) {
    console.error('❌ No API key found. Set OPENCODE_API_KEY environment variable.');
    process.exit(1);
  }
  
  console.log('🚀 Model Benchmark Starting...\n');
  console.log('Models:', MODELS.map(m => m.name).join(', '));
  console.log('Tests:', Object.values(TESTS).map(t => t.name).join(', '));
  console.log('─'.repeat(80));
  
  const results = {};
  
  for (const model of MODELS) {
    results[model.id] = {};
    console.log(`\n📊 Testing ${model.name}...`);
    
    for (const [testKey, test] of Object.entries(TESTS)) {
      process.stdout.write(`   ${test.name}... `);
      
      const result = await callModel(model, test, apiKey);
      results[model.id][testKey] = result;
      
      if (result.success) {
        console.log(`✅ ${result.latency.toFixed(0)}ms, ${result.tokensPerSec.toFixed(1)} tok/s`);
      } else {
        console.log(`❌ ${result.error}`);
      }
      
      // Small delay between requests
      await new Promise(r => setTimeout(r, 500));
    }
  }
  
  // Print summary
  console.log('\n' + '═'.repeat(80));
  console.log('📈 BENCHMARK SUMMARY');
  console.log('═'.repeat(80));
  
  // Latency comparison
  console.log('\n⏱️  LATENCY (lower is better):');
  console.log('─'.repeat(60));
  for (const model of MODELS) {
    const latency = results[model.id].latency?.latency || 0;
    const bar = '█'.repeat(Math.min(50, Math.floor(latency / 100)));
    console.log(`${model.name.padEnd(25)} ${latency.toFixed(0).padStart(6)}ms ${bar}`);
  }
  
  // Throughput comparison
  console.log('\n🚀 THROUGHPUT (tokens/sec, higher is better):');
  console.log('─'.repeat(60));
  for (const model of MODELS) {
    const tps = results[model.id].throughput?.tokensPerSec || 0;
    const bar = '█'.repeat(Math.min(50, Math.floor(tps / 2)));
    console.log(`${model.name.padEnd(25)} ${tps.toFixed(1).padStart(6)} tok/s ${bar}`);
  }
  
  // Quality comparison
  console.log('\n🧠 QUALITY (Complex Reasoning):');
  console.log('─'.repeat(60));
  for (const model of MODELS) {
    const quality = results[model.id].quality;
    if (quality?.success) {
      const wordCount = quality.content.split(/\s+/).length;
      console.log(`${model.name.padEnd(25)} ${wordCount} words, ${quality.latency.toFixed(0)}ms`);
    } else {
      console.log(`${model.name.padEnd(25)} ❌ Failed`);
    }
  }
  
  // Tool calling comparison
  console.log('\n🔧 TOOL CALLING:');
  console.log('─'.repeat(60));
  for (const model of MODELS) {
    const tool = results[model.id].toolCalling;
    if (tool?.success) {
      const called = tool.toolCalls.length > 0;
      console.log(`${model.name.padEnd(25)} ${called ? '✅ Called tool' : '❌ No tool call'}`);
    } else {
      console.log(`${model.name.padEnd(25)} ❌ Failed`);
    }
  }
  
  // Coding comparison
  console.log('\n💻 CODING (JavaScript):');
  console.log('─'.repeat(60));
  for (const model of MODELS) {
    const coding = results[model.id].coding;
    if (coding?.success) {
      const hasFunction = coding.content.includes('function');
      const hasErrorHandling = coding.content.includes('try') || coding.content.includes('catch') || coding.content.includes('throw');
      console.log(`${model.name.padEnd(25)} ${hasFunction ? '✅ Function' : '❌ No function'}, ${hasErrorHandling ? '✅ Error handling' : '❌ No error handling'}`);
    } else {
      console.log(`${model.name.padEnd(25)} ❌ Failed`);
    }
  }
  
  // Multilingual comparison
  console.log('\n🌍 MULTILINGUAL:');
  console.log('─'.repeat(60));
  for (const model of MODELS) {
    const multi = results[model.id].multilingual;
    if (multi?.success) {
      const hasFrench = multi.content.toLowerCase().includes('bonjour') || multi.content.includes('français');
      const hasSpanish = multi.content.toLowerCase().includes('hola') || multi.content.includes('español');
      const hasJapanese = multi.content.includes('Japanese') || multi.content.includes('日本語') || multi.content.includes('こんにちは');
      console.log(`${model.name.padEnd(25)} FR:${hasFrench ? '✅' : '❌'} ES:${hasSpanish ? '✅' : '❌'} JP:${hasJapanese ? '✅' : '❌'}`);
    } else {
      console.log(`${model.name.padEnd(25)} ❌ Failed`);
    }
  }
  
  // Overall score
  console.log('\n🏆 OVERALL SCORE:');
  console.log('─'.repeat(60));
  for (const model of MODELS) {
    let score = 0;
    let total = 0;
    
    // Latency score (lower is better, max 20 points)
    const latency = results[model.id].latency?.latency || Infinity;
    if (latency < 1000) score += 20;
    else if (latency < 2000) score += 15;
    else if (latency < 5000) score += 10;
    else score += 5;
    total += 20;
    
    // Throughput score (higher is better, max 20 points)
    const tps = results[model.id].throughput?.tokensPerSec || 0;
    if (tps > 50) score += 20;
    else if (tps > 20) score += 15;
    else if (tps > 10) score += 10;
    else score += 5;
    total += 20;
    
    // Quality score (max 20 points)
    if (results[model.id].quality?.success) score += 20;
    total += 20;
    
    // Tool calling score (max 20 points)
    if (results[model.id].toolCalling?.toolCalls?.length > 0) score += 20;
    else if (results[model.id].toolCalling?.success) score += 10;
    total += 20;
    
    // Coding score (max 20 points)
    if (results[model.id].coding?.success) {
      const hasFunction = results[model.id].coding.content.includes('function');
      const hasErrorHandling = results[model.id].coding.content.includes('try') || results[model.id].coding.content.includes('catch');
      if (hasFunction && hasErrorHandling) score += 20;
      else if (hasFunction) score += 15;
      else score += 10;
    }
    total += 20;
    
    const percentage = ((score / total) * 100).toFixed(0);
    const bar = '█'.repeat(Math.floor(percentage / 2));
    console.log(`${model.name.padEnd(25)} ${score}/${total} (${percentage}%) ${bar}`);
  }
  
  console.log('\n' + '═'.repeat(80));
  console.log('Benchmark complete!');
}

// Run if called directly
if (require.main === module) {
  runBenchmark().catch(console.error);
}

module.exports = { runBenchmark, MODELS, TESTS };
