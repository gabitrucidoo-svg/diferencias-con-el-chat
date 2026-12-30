import { defineConfig } from 'astro/config';
import wix from '@wix/astro';
import react from '@astrojs/react';
import wixHostingAdapter from '@wix/astro-wix-hosting-adapter';
export default defineConfig({ integrations: [wix(), react()], security: { checkOrigin: false }, adapter: wixHostingAdapter(), output: 'server' });
