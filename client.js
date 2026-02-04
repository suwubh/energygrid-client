const crypto = require("crypto");
const http = require("http");

const CONFIG = {
  API_URL: "http://localhost:3000",
  ENDPOINT: "/device/real/query",
  SECRET_TOKEN: "interview_token_123",
  TOTAL_DEVICES: 500,
  BATCH_SIZE: 10,
  RATE_LIMIT_MS: 1000,
};

//md5 signaturegenerationn for auth
function generateSignature(url, token, timestamp) {
  const payload = url + token + timestamp;
  return crypto.createHash("md5").update(payload).digest("hex");
}

//500 serial numbers generator
function generateSerialNumbers(count) {
  return Array.from({ length: count }, (_, i) =>
    `SN-${String(i).padStart(3, "0")}`
  );
}

//batches created from array
function createBatches(array, batchSize) {
  const batches = [];
  for (let i = 0; i < array.length; i += batchSize) {
    batches.push(array.slice(i, i + batchSize));
  }
  return batches;
}

function makeRequest(snList) {
  return new Promise((resolve, reject) => {
    const timestamp = Date.now().toString();
    const signature = generateSignature(
      CONFIG.ENDPOINT,
      CONFIG.SECRET_TOKEN,
      timestamp
    );

    const postData = JSON.stringify({ sn_list: snList });

    const options = {
      hostname: "localhost",
      port: 3000,
      path: CONFIG.ENDPOINT,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(postData),
        signature: signature,
        timestamp: timestamp,
      },
    };

    const req = http.request(options, (res) => {
      let data = "";

      res.on("data", (chunk) => {
        data += chunk;
      });

      res.on("end", () => {
        try {
          const parsed = JSON.parse(data);
          if (res.statusCode === 200) {
            resolve(parsed.data);
          } else {
            reject({
              statusCode: res.statusCode,
              error: parsed.error || "Unknown error",
              batch: snList,
            });
          }
        } catch (err) {
          reject({
            statusCode: res.statusCode,
            error: "Failed to parse response",
            batch: snList,
          });
        }
      });
    });

    req.on("error", (err) => {
      reject({
        statusCode: 0,
        error: err.message,
        batch: snList,
      });
    });

    req.write(postData);
    req.end();
  });
}

//process batch with retries
async function processBatchWithRetry(batch, maxRetries = 3) {
  let retries = 0;

  while (retries < maxRetries) {
    try {
      const result = await makeRequest(batch);
      return { success: true, data: result };
    } catch (error) {
      retries++;

      if (error.statusCode === 429) {
        console.log(`Rate limit hit for batch. Retry ${retries}/${maxRetries}...`); // rate limit hit-wait and retry
        await sleep(1500);
      } else if (retries < maxRetries) {

        console.log(`Error: ${error.error}. Retry ${retries}/${maxRetries}...`);  // otherr error-retry with backoff
        await sleep(500 * retries);
      } else {
        // max retries reached
        return { success: false, error: error.error, batch: error.batch };
      }
    }
  }

  return { success: false, error: "Max retries exceeded", batch };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

//main data fetcher
async function fetchAllDeviceData() {
  console.log("Starting EnergyGrid Data Aggregator");
  console.log(`Total Devices: ${CONFIG.TOTAL_DEVICES}`);
  console.log(`Batch Size: ${CONFIG.BATCH_SIZE}`);
  console.log(`Rate Limit: ${CONFIG.RATE_LIMIT_MS}ms between requests\n`);

  const serialNumbers = generateSerialNumbers(CONFIG.TOTAL_DEVICES);
  console.log(`Generated ${serialNumbers.length} serial numbers`);

  const batches = createBatches(serialNumbers, CONFIG.BATCH_SIZE);
  console.log(`Created ${batches.length} batches\n`);

  const allResults = [];
  const failedBatches = [];
  const startTime = Date.now();

  for (let i = 0; i < batches.length; i++) {
    const batchStartTime = Date.now();

    console.log(`Processing batch ${i + 1}/${batches.length} (${batches[i].length} devices)...`);

    const result = await processBatchWithRetry(batches[i]);

    if (result.success) {
      allResults.push(...result.data);
      console.log(`Batch ${i + 1} completed successfully`);
    } else {
      failedBatches.push(result);
      console.log(`Batch ${i + 1} failed: ${result.error}`);
    }

    //rate limit with wait of 1s between req
    if (i < batches.length - 1) {
      const elapsed = Date.now() - batchStartTime;
      const waitTime = Math.max(CONFIG.RATE_LIMIT_MS - elapsed, 0);

      if (waitTime > 0) {
        console.log(`Waiting ${waitTime}ms before next request...\n`);
        await sleep(waitTime);
      }
    }
  }

  const totalTime = ((Date.now() - startTime) / 1000).toFixed(2);

  //final report
  console.log("\n" + "=".repeat(60));
  console.log("AGGREGATION REPORT");
  console.log("=".repeat(60));
  console.log(`Total Devices Requested: ${CONFIG.TOTAL_DEVICES}`);
  console.log(`Successfully Fetched: ${allResults.length}`);
  console.log(`Failed Batches: ${failedBatches.length}`);
  console.log(`Total Time: ${totalTime}s`);
  console.log(`Average Time per Request: ${(totalTime / batches.length).toFixed(2)}s`);

  const onlineCount = allResults.filter(d => d.status === "Online").length;
  const offlineCount = allResults.filter(d => d.status === "Offline").length;
  console.log(`\nStatus Summary:`);
  console.log(`Online: ${onlineCount} (${((onlineCount / allResults.length) * 100).toFixed(1)}%)`);
  console.log(`Offline: ${offlineCount} (${((offlineCount / allResults.length) * 100).toFixed(1)}%)`);

  const powers = allResults.map(d => parseFloat(d.power));
  const avgPower = (powers.reduce((a, b) => a + b, 0) / powers.length).toFixed(2);
  const maxPower = Math.max(...powers).toFixed(2);
  const minPower = Math.min(...powers).toFixed(2);
  console.log(`\nPower Statistics:`);
  console.log(`Average: ${avgPower} kW`);
  console.log(`Maximum: ${maxPower} kW`);
  console.log(`Minimum: ${minPower} kW`);

  if (failedBatches.length > 0) {
    console.log(`\nFailed Batches Details:`);
    failedBatches.forEach((fb, idx) => {
      console.log(`  ${idx + 1}. Error: ${fb.error}`);
    });
  }

  console.log("=".repeat(60) + "\n");

  return {
    success: failedBatches.length === 0,
    results: allResults,
    failed: failedBatches,
    stats: {
      totalDevices: CONFIG.TOTAL_DEVICES,
      fetched: allResults.length,
      failed: failedBatches.length,
      totalTime: totalTime,
      online: onlineCount,
      offline: offlineCount,
      avgPower: avgPower,
    },
  };
}

if (require.main === module) {
  fetchAllDeviceData()
    .then((report) => {
      if (report.success) {
        console.log("All data fetched successfully!");
        process.exit(0);
      } else {
        console.log("Completed with some failures");
        process.exit(1);
      }
    })
    .catch((err) => {
      console.error("Fatal error:", err);
      process.exit(1);
    });
}

module.exports = { fetchAllDeviceData, generateSignature };