const crypto = require("crypto");

//tests for signaturegenration
function generateSignature(url, token, timestamp) {
  const payload = url + token + timestamp;
  return crypto.createHash("md5").update(payload).digest("hex");
}

function testSignatureGeneration() {
  console.log("Running Signature Generation Tests\n");

  const tests = [
    {
      name: "Test 1: Basic signature",
      url: "/device/real/query",
      token: "interview_token_123",
      timestamp: "1234567890",
      expected: crypto
        .createHash("md5")
        .update("/device/real/queryinterview_token_1231234567890")
        .digest("hex"),
    },
    {
      name: "Test 2: Current timestamp",
      url: "/device/real/query",
      token: "interview_token_123",
      timestamp: Date.now().toString(),
      expected: null, //will compute expected dynamically
    },
    {
      name: "Test 3: Different URL",
      url: "/different/endpoint",
      token: "interview_token_123",
      timestamp: "9876543210",
      expected: crypto
        .createHash("md5")
        .update("/different/endpointinterview_token_1239876543210")
        .digest("hex"),
    },
  ];

  let passed = 0;
  let failed = 0;

  tests.forEach((test) => {
    const result = generateSignature(test.url, test.token, test.timestamp);
    const expected = test.expected || crypto
      .createHash("md5")
      .update(test.url + test.token + test.timestamp)
      .digest("hex");

    const success = result === expected;

    console.log(`${success ? "✅" : "❌"} ${test.name}`);
    console.log(`   URL: ${test.url}`);
    console.log(`   Timestamp: ${test.timestamp}`);
    console.log(`   Generated: ${result}`);
    console.log(`   Expected:  ${expected}`);
    console.log();

    if (success) {
      passed++;
    } else {
      failed++;
    }
  });

  console.log("=".repeat(60));
  console.log(`Test Results: ${passed} passed, ${failed} failed`);
  console.log("=".repeat(60));

  return failed === 0;
}

function demonstrateSignature() {
  console.log("\nSignature Generation Example\n");

  const url = "/device/real/query";
  const token = "interview_token_123";
  const timestamp = Date.now().toString();

  console.log("Input:");
  console.log(`  URL:       ${url}`);
  console.log(`  Token:     ${token}`);
  console.log(`  Timestamp: ${timestamp}`);

  const payload = url + token + timestamp;
  console.log(`\nConcatenated Payload:`);
  console.log(`  "${payload}"`);

  const signature = generateSignature(url, token, timestamp);
  console.log(`\nMD5 Signature:`);
  console.log(`  ${signature}`);

  console.log(`\nHTTP Headers to send:`);
  console.log(`  timestamp: ${timestamp}`);
  console.log(`  signature: ${signature}`);
  console.log();
}

//run tests if executed directly
if (require.main === module) {
  const success = testSignatureGeneration();
  demonstrateSignature();

  process.exit(success ? 0 : 1);
}

module.exports = { generateSignature, testSignatureGeneration };