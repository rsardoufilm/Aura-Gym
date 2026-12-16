#!/usr/bin/env node
/**
 * Validates the installed Capacitor Firebase Authentication package and generated Android
 * project after cap sync. Fails closed on mismatched package, bridge metadata or Gradle wiring.
 */
import fs from 'node:fs'
import path from 'node:path'

const read = (file) => {
  try { return fs.readFileSync(path.resolve(file), 'utf8') }
  catch (error) { throw new Error(`Cannot read ${file}: ${error.message}`) }
}
const json = (file) => {
  try { return JSON.parse(read(file)) }
  catch (error) { throw new Error(`Invalid JSON in ${file}: ${error.message}`) }
}
const problems = []
const pkg = json('package.json')
const lock = json('package-lock.json')
const pluginPkg = json('node_modules/@capacitor-firebase/authentication/package.json')
const capCore = json('node_modules/@capacitor/core/package.json')
const config = json('capacitor.config.json')
const settings = read('android/capacitor.settings.gradle')
const variables = read('android/variables.gradle')
const appGradle = read('android/app/capacitor.build.gradle')
const activity = read('android/app/src/main/java/ch/duartesantos/opengym/MainActivity.java')
const plugins = json('android/app/src/main/assets/capacitor.plugins.json')
const googleServices = json('android/app/google-services.json')
const nativeClass = 'io.capawesome.capacitorjs.plugins.firebase.authentication.FirebaseAuthenticationPlugin'
const entry = plugins.find((item) => item.pkg === '@capacitor-firebase/authentication')
const projectLine = settings.split(/\r?\n/).find((line) =>
  line.includes('projectDir') && line.includes('@capacitor-firebase/authentication/android'))
const alias = projectLine?.match(/project\(['"]([^'"]+)['"]\)/)?.[1]
const includeLine = alias && settings.split(/\r?\n/).find((line) =>
  line.includes('include') && line.includes(alias))
const linked = alias && appGradle.split(/\r?\n/).some((line) =>
  line.includes('implementation') && line.includes(alias))
const pluginJava = read('node_modules/@capacitor-firebase/authentication/android/src/main/java/io/capawesome/capacitorjs/plugins/firebase/authentication/FirebaseAuthenticationPlugin.java')
const pluginJs = read('node_modules/@capacitor-firebase/authentication/dist/esm/index.js')

if (pkg.dependencies?.['@capacitor-firebase/authentication'] !== '^8.7.0')
  problems.push('package.json must declare @capacitor-firebase/authentication ^8.7.0')
if (pkg.dependencies?.['@capacitor/core'] !== '^8.5.3')
  problems.push('package.json must declare @capacitor/core ^8.5.3')
if (lock.packages?.['node_modules/@capacitor-firebase/authentication']?.version !== '8.7.0')
  problems.push('lockfile must resolve @capacitor-firebase/authentication to 8.7.0')
if (lock.packages?.['node_modules/@capacitor/core']?.version !== '8.5.3')
  problems.push('lockfile must resolve @capacitor/core to 8.5.3')
if (pluginPkg.version !== '8.7.0' || capCore.version !== '8.5.3')
  problems.push('installed plugin/Core versions differ from the audited, tested pair')
if (!config.plugins?.FirebaseAuthentication?.providers?.includes('google.com'))
  problems.push('capacitor.config.json must include providers=["google.com"]')
const androidClient = googleServices.client?.find(item => item.client_info?.android_client_info?.package_name === 'ch.duartesantos.opengym.test')
const hasWebOAuthClient = (androidClient?.oauth_client || []).some(item => item.client_type === 3 && item.client_id)
if (!androidClient) problems.push('google-services.json must include Android package ch.duartesantos.opengym.test')
if (!hasWebOAuthClient) problems.push('google-services.json must include an OAuth Web client (client_type=3) for default_web_client_id')
if (!/rgcfaIncludeGoogle\\s*=\\s*true/.test(variables)) problems.push('android/variables.gradle must set rgcfaIncludeGoogle = true')
if (config.plugins?.FirebaseAuthentication?.skipNativeAuth !== true)
  problems.push('capacitor.config.json must keep skipNativeAuth=true')
if (!pluginJs.includes('registerPlugin') || !pluginJs.includes('FirebaseAuthentication'))
  problems.push('installed JS package does not register FirebaseAuthentication')
if (!/public void signInWithGoogle\s*\(/.test(pluginJava))
  problems.push('official native source lacks signInWithGoogle')
if (!/@CapacitorPlugin\(name = "FirebaseAuthentication"\)/.test(pluginJava))
  problems.push('official native source lacks matching @CapacitorPlugin annotation')
if (entry?.classpath !== nativeClass)
  problems.push('generated Capacitor plugin registry maps the wrong native class')
if (!projectLine || !alias || !includeLine)
  problems.push('generated Capacitor Gradle settings do not include the Firebase plugin project')
if (!linked)
  problems.push('app Gradle does not link the exact Firebase plugin project alias')
if (activity.includes('FirebaseAuthenticationPlugin') || activity.includes('registerPlugin(FirebaseAuthentication'))
  problems.push('MainActivity must not manually register FirebaseAuthentication; Capacitor auto-registers it from capacitor.plugins.json')
if (process.env.VITE_FIREBASE_AUTH_DOMAIN !== 'aura-gym-bc8c5.firebaseapp.com')
  problems.push('VITE_FIREBASE_AUTH_DOMAIN was changed')

if (problems.length) {
  console.error('Android Firebase Authentication pre-build validation failed:')
  for (const problem of problems) console.error(' - ' + problem)
  process.exit(1)
}
console.log(`Android Firebase Authentication source/sync gate passed: plugin ${pluginPkg.version}, Capacitor ${capCore.version}, class ${nativeClass}, Gradle alias ${alias}.`)
