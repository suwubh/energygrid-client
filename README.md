# EnergyGrid Data Aggregator

This is my solution for fetching telemetry data from 500 solar inverters through the EnergyGrid API. The main challenge was working within strict rate limits (1 request per second) and implementing proper authentication.

## Running the Solution

You'll need Node.js installed (I used v14+). First, make sure the mock API server is running:

```bash
cd mock-api
npm install
npm start
```

The server should show "EnergyGrid Mock API running on port 3000". Keep that terminal open.

In a new terminal, run the client:

```bash
cd energygrid-client
node client.js
```

The program will take about 50 seconds to fetch all 500 devices. You'll see progress updates for each batch and a final summary report.

## How It Works

The API has two main constraints: you can only make 1 request per second, and each request can fetch a maximum of 10 devices. So I needed to batch 500 devices into groups of 10, which gives us 50 total requests.

### Rate Limiting Approach

I went with sequential processing instead of trying to use queues or complex throttling. Since we can only do 1 request per second anyway, there's no benefit to parallelization. The code tracks how long each request takes, then waits the remaining time to hit exactly 1000ms before starting the next one.

```javascript
const elapsed = Date.now() - batchStartTime;
const waitTime = Math.max(1000 - elapsed, 0);
if (waitTime > 0) await sleep(waitTime);
```

Most requests complete in just a few milliseconds, so we end up waiting about 997-998ms between them.

### Authentication

Every request needs a signature header calculated as MD5(URL + Token + Timestamp). I generate a fresh timestamp for each request and compute the MD5 hash using Node's crypto module:

```javascript
function generateSignature(url, token, timestamp) {
  const payload = url + token + timestamp;
  return crypto.createHash("md5").update(payload).digest("hex");
}
```

### Error Handling

The code retries failed requests up to 3 times. If we hit a 429 rate limit error (which shouldn't happen with proper timing), it waits 1.5 seconds before retrying. Other errors use exponential backoff. In practice, the timing works well enough that retries aren't needed.

## Code Organization

I split the code into separate functions to keep things organized:

- `generateSignature()` - handles the MD5 authentication
- `generateSerialNumbers()` - creates the list of 500 device IDs
- `createBatches()` - splits devices into groups of 10
- `makeRequest()` - makes a single API call
- `processBatchWithRetry()` - wraps requests with retry logic
- `fetchAllDeviceData()` - orchestrates everything

## Performance

With 50 batches at 1 request per second, the theoretical minimum time is 50 seconds. The actual runtime is around 49-52 seconds depending on system performance. Each batch processes 10 devices, so we're getting the maximum throughput possible given the API constraints.

## Testing

There's a test.js file that validates the signature generation logic. You can run it with:

```bash
node test.js
```

It shows the signature calculation for a few test cases to verify the implementation is correct.

## Assumptions

A few assumptions I made while building this:

1. The mock server will stay running for the full ~50 seconds needed to complete
2. Network latency is minimal since everything runs on localhost
3. The serial number format SN-000 through SN-499 is acceptable
4. Results don't need to be saved to a file (just displayed in the console)
5. This is a one-time batch job, not a continuous monitoring system

## What Could Be Improved

For a production system, I'd probably add:

- Save results to a database or JSON file instead of just logging
- Track progress so the job can resume if interrupted
- More detailed error logging (maybe to a file)
- Configuration file instead of hardcoded values
- Better monitoring and metrics

But for this assignment, I focused on getting the core functionality right - respecting rate limits, proper authentication, and clean code structure.

## Dependencies

The solution uses only Node.js built-in modules (crypto and http), no external packages needed.