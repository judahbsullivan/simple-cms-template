const http = require('http');

const email = 'admin@example.com';
const password = 'password';
const baseUrl = 'http://localhost:8055';

// Helper for making HTTP requests
function request(method, path, body = null, token = null) {
    return new Promise((resolve, reject) => {
        const url = new URL(path, baseUrl);
        const options = {
            method,
            hostname: url.hostname,
            port: url.port,
            path: url.pathname + url.search,
            headers: {
                'Content-Type': 'application/json',
            },
        };

        if (token) {
            options.headers['Authorization'] = `Bearer ${token}`;
        }

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                try {
                    const json = JSON.parse(data);
                    if (res.statusCode >= 200 && res.statusCode < 300) {
                        resolve(json);
                    } else {
                        reject({ statusCode: res.statusCode, error: json });
                    }
                } catch (e) {
                    reject({ statusCode: res.statusCode, error: data });
                }
            });
        });

        req.on('error', (e) => reject(e));

        if (body) {
            req.write(JSON.stringify(body));
        }
        req.end();
    });
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function main() {
    let collection = 'test_auto_gen_' + Date.now();
    let accessToken = null;

    try {
        // 1. Auth
        console.log('Authenticating...');
        const authRes = await request('POST', '/auth/login', { email, password });
        accessToken = authRes.data.access_token;
        console.log('Authenticated.');

        // 2. Create Collection
        console.log('Creating test collection:', collection);
        await request('POST', '/collections', { collection, schema: {}, meta: {} }, accessToken);

        // 3. Create Fields
        console.log('Creating fields...');
        // Quantity
        await request('POST', `/fields/${collection}`, {
            field: 'quantity',
            type: 'integer',
            meta: { interface: 'input', required: false },
            schema: {}
        }, accessToken);

        // Price
        await request('POST', `/fields/${collection}`, {
            field: 'price',
            type: 'integer',
            meta: { interface: 'input', required: false },
            schema: {}
        }, accessToken);

        // Total (Computed)
        await request('POST', `/fields/${collection}`, {
            field: 'total',
            type: 'integer',
            meta: {
                interface: 'auto-gen-interface',
                options: { template: '{{ MULTIPLY(quantity, price) }}' },
                readonly: true
            },
            schema: {}
        }, accessToken);

        // Wait for schema cache to maybe invalidate/update? (Hook logic clears cache on field update)
        // But field creation triggers schema cache clear.

        // 4. Test Create
        console.log('Testing create Item (5 * 10)...');
        const createRes = await request('POST', `/items/${collection}`, { quantity: 5, price: 10 }, accessToken);
        const item = createRes.data;

        if (item.total !== 50) {
            throw new Error(`Create calculation failed. Expected 50, got ${item.total}`);
        }
        console.log(`✅ Create passed: 5 * 10 = ${item.total}`);

        // 5. Test Update
        console.log('Testing update Item (Quantity 20, Price remains 10)...');
        const updateRes = await request('PATCH', `/items/${collection}/${item.id}`, { quantity: 20 }, accessToken);
        const updatedItem = updateRes.data;

        if (updatedItem.total !== 200) {
            throw new Error(`Update calculation failed. Expected 200, got ${updatedItem.total}`);
        }
        console.log(`✅ Update passed: 20 * 10 = ${updatedItem.total}`);

        console.log('🎉 All tests passed successfully!');

    } catch (err) {
        console.error('Test failed:', JSON.stringify(err, null, 2));
        process.exit(1);
    } finally {
        // Cleanup
        if (accessToken) {
            console.log('Cleaning up...');
            try {
                await request('DELETE', `/collections/${collection}`, null, accessToken);
            } catch (e) {
                console.warn('Cleanup failed:', e);
            }
        }
    }
}

main();
