#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const endpoint = (process.env.APPWRITE_ENDPOINT || process.env.VITE_APPWRITE_ENDPOINT || '').replace(/\/+$/, '');
const projectId = process.env.APPWRITE_PROJECT_ID || process.env.VITE_APPWRITE_PROJECT_ID || '';
const apiKey = process.env.APPWRITE_API_KEY || '';

if (!endpoint || !projectId || !apiKey) {
  console.error('Missing required env vars: APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_API_KEY');
  process.exit(1);
}

const configPath = path.resolve(process.cwd(), 'appwrite.json');
const schema = JSON.parse(fs.readFileSync(configPath, 'utf8'));

async function api(method, route, body) {
  const res = await fetch(`${endpoint}${route}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Appwrite-Project': projectId,
      'X-Appwrite-Key': apiKey,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 409) {
    return { conflict: true, data: null };
  }

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { message: text };
  }

  if (!res.ok) {
    throw new Error(`${method} ${route} failed (${res.status}): ${json?.message || text}`);
  }
  return { conflict: false, data: json };
}

async function waitForAttributesAvailable(dbId, colId, expectedKeys) {
  if (!expectedKeys.length) return;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const res = await api('GET', `/databases/${dbId}/collections/${colId}/attributes`);
    const attrs = Array.isArray(res.data?.attributes) ? res.data.attributes : [];
    const byKey = new Map(attrs.map((a) => [a.key, a.status]));
    const failed = expectedKeys.filter((k) => byKey.get(k) === 'failed');
    if (failed.length > 0) {
      throw new Error(`Attributes failed for ${colId}: ${failed.join(', ')}`);
    }
    const allAvailable = expectedKeys.every((k) => byKey.get(k) === 'available');
    if (allAvailable) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for attributes on ${colId} to become available.`);
}

async function run() {
  console.log(`Provisioning Appwrite project ${projectId} at ${endpoint}...`);

  for (const db of schema.databases || []) {
    const res = await api('POST', '/databases', {
      databaseId: db.$id,
      name: db.name,
      enabled: db.enabled ?? true,
    });
    console.log(res.conflict ? `  Database "${db.$id}" already exists` : `  Created database "${db.$id}"`);
  }

  for (const col of schema.collections || []) {
    const dbId = col.databaseId;
    const colRes = await api('POST', `/databases/${dbId}/collections`, {
      collectionId: col.$id,
      name: col.name,
      documentSecurity: col.documentSecurity ?? true,
      permissions: Array.isArray(col.permissions) ? col.permissions : ['create("users")'],
      enabled: true,
    });
    console.log(
      colRes.conflict
        ? `  Collection "${col.$id}" already exists`
        : `  Created collection "${col.$id}"`
    );
    if (colRes.conflict) {
      await api('PUT', `/databases/${dbId}/collections/${col.$id}`, {
        name: col.name,
        documentSecurity: col.documentSecurity ?? true,
        permissions: Array.isArray(col.permissions) ? col.permissions : ['create("users")'],
        enabled: true,
      });
    }

    for (const attr of col.attributes || []) {
      const attrRes = await api('POST', `/databases/${dbId}/collections/${col.$id}/attributes/string`, {
        key: attr.key,
        size: attr.size,
        required: attr.required ?? false,
      });
      if (!attrRes.conflict) {
        console.log(`    + attribute ${col.$id}.${attr.key}`);
      }
    }

    // Poll until all attributes reach "available" before creating indexes (no blind sleep)
    await waitForAttributesAvailable(
      dbId,
      col.$id,
      (col.attributes || []).map((a) => a.key)
    );

    for (const idx of col.indexes || []) {
      const idxRes = await api('POST', `/databases/${dbId}/collections/${col.$id}/indexes`, {
        key: idx.key,
        type: idx.type || 'key',
        attributes: idx.attributes,
      });
      if (!idxRes.conflict) {
        console.log(`    + index ${col.$id}.${idx.key}`);
      }
    }
  }

  for (const bucket of schema.buckets || []) {
    const bRes = await api('POST', '/storage/buckets', {
      bucketId: bucket.$id,
      name: bucket.name,
      fileSecurity: bucket.fileSecurity ?? true,
      permissions: ['create("users")'],
      enabled: bucket.enabled ?? true,
      maximumFileSize: bucket.maximumFileSize ?? 2097152,
      allowedFileExtensions: bucket.allowedFileExtensions ?? ['png', 'jpg', 'jpeg', 'webp'],
    });
    console.log(
      bRes.conflict ? `  Bucket "${bucket.$id}" already exists` : `  Created bucket "${bucket.$id}"`
    );
  }

  console.log('Appwrite provisioning complete!');
}

run().catch((err) => {
  console.error('Setup failed:', err.message);
  process.exit(1);
});
