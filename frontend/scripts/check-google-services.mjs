#!/usr/bin/env node
/**
 * Validate the Firebase Android configuration without printing API keys or OAuth client IDs.
 * The sideloadDebug variant uses applicationId ch.duartesantos.opengym.test.
 */
import fs from 'node:fs'
const file = process.argv[2] || 'android/app/google-services.json'
let config
try { config = JSON.parse(fs.readFileSync(file, 'utf8')) }
catch (error) {
  console.error(`Invalid or missing Firebase Android configuration at ${file}: ${error.message}`)
  process.exit(1)
}
const expectedPackage = 'ch.duartesantos.opengym.test'
const client = config.client?.find(item => item.client_info?.android_client_info?.package_name === expectedPackage)
if (!client) {
  console.error(`google-services.json has no Android client for ${expectedPackage}. Register this exact package in Firebase Console and download a fresh config.`)
  process.exit(1)
}
const webClient = (client.oauth_client || []).find(item => item.client_type === 3 && item.client_id)
if (!webClient) {
  console.error('google-services.json is missing OAuth client_type=3. Firebase will not generate default_web_client_id.')
  process.exit(1)
}
if (config.project_info?.project_id !== 'aura-gym-bc8c5') {
  console.error('google-services.json belongs to a different Firebase project; expected aura-gym-bc8c5.')
  process.exit(1)
}
console.log('Firebase Android configuration validated: expected package, Firebase project and OAuth Web client are present.')
