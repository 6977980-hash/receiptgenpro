// Draws the sample receipts shown on the receipt pages: fills in each form
// with tools/sample-receipts-data.js in Chromium, exports it with the
// site's own "Download PNG", writes SAMPLE across it and saves
// wp-content/themes/receiptgenpro/assets/img/samples/<slug>.webp.
//
// Run (needs Playwright with Chromium, PHP and internet for cdnjs):
//   node tools/make-sample-receipts.js [slug …]
// It prints each picture's size, which goes in inc/sample-receipts.php.
'use strict';

const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { execFileSync } = require( 'node:child_process' );
const { chromium } = require( 'playwright' );
const samples = require( './sample-receipts-data.js' );

const ROOT = path.join( __dirname, '..' );
const THEME = path.join( ROOT, 'wp-content/themes/receiptgenpro' );
const OUT = path.join( THEME, 'assets/img/samples' );
const SITE = 'https://receiptgenpro.com';
const LIBS = process.env.RF_LIBS; // optional folder with the three cdnjs files

function pageHtml( slug ) {
	const page = JSON.parse( execFileSync( 'php', [ path.join( ROOT, 'tests/php/render-generator.php' ), slug ], { encoding: 'utf8' } ) );
	const live = ( s ) => s.split( 'https://example.com' ).join( SITE );
	return '<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="/main.css"></head><body>' + live( page.html ) +
		'<script>window.rfReceipt=' + live( JSON.stringify( page.data ) ) + '</script><script src="/generator.js"></script></body></html>';
}

async function make( browser, slug ) {
	const { design, fields, items } = samples[ slug ];
	const context = await browser.newContext( { viewport: { width: 1300, height: 900 }, acceptDownloads: true } );
	const page = await context.newPage();
	const html = pageHtml( slug );
	await context.route( '**/*', ( route ) => {
		const url = route.request().url();
		if ( url === SITE + '/' + slug + '/' ) {
			return route.fulfill( { body: html, contentType: 'text/html' } );
		}
		if ( url === SITE + '/main.css' ) {
			return route.fulfill( { path: path.join( THEME, 'assets/css/main.css' ), contentType: 'text/css' } );
		}
		if ( url === SITE + '/generator.js' ) {
			return route.fulfill( { path: path.join( THEME, 'assets/js/receipt-generator.js' ), contentType: 'text/javascript' } );
		}
		if ( url.startsWith( 'https://cdnjs.cloudflare.com/' ) ) {
			return LIBS ? route.fulfill( { path: path.join( LIBS, path.basename( url ) ), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } } ) : route.continue();
		}
		return route.abort();
	} );
	await page.goto( SITE + '/' + slug + '/' );
	await page.waitForFunction( () => window.qrcode && document.querySelector( '.rf-receipt-qr img' ) );
	await page.evaluate( ( s ) => {
		const set = ( el, value ) => {
			el.value = value;
			if ( el.value !== String( value ) ) {
				throw new Error( el.id + ' did not take ' + value );
			}
			el.dispatchEvent( new Event( 'input', { bubbles: true } ) );
			el.dispatchEvent( new Event( 'change', { bubbles: true } ) );
		};
		document.querySelector( 'input[name="rf-design"][value="' + s.design + '"]' ).click();
		Object.keys( s.fields ).forEach( ( id ) => set( document.getElementById( id ), s.fields[ id ] ) );
		const rows = () => Array.from( document.querySelectorAll( '.rf-item-row' ) );
		while ( rows().length < s.items.length ) {
			document.getElementById( 'rf-add-item' ).click();
		}
		s.items.forEach( ( it, i ) => {
			[ '.rf-item-name', '.rf-item-qty', '.rf-item-price' ].forEach( ( sel, n ) => set( rows()[ i ].querySelector( sel ), it[ n ] ) );
		} );
	}, { design, fields, items } );
	await page.waitForTimeout( 500 );
	const [ file ] = await Promise.all( [ page.waitForEvent( 'download' ), page.click( '#rf-download-png' ) ] );
	const png = fs.readFileSync( await file.path() ).toString( 'base64' );

	// SAMPLE, large and red, from edge to edge and repeated down the receipt.
	const result = await page.evaluate( async ( { png, width } ) => {
		const img = new Image();
		img.src = 'data:image/png;base64,' + png;
		await img.decode();
		const c = document.createElement( 'canvas' );
		c.width = width;
		c.height = Math.round( img.height * width / img.width );
		const ctx = c.getContext( '2d' );
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage( img, 0, 0, c.width, c.height );
		const marks = Math.max( 1, Math.round( c.height / ( width * 0.62 ) ) );
		ctx.fillStyle = 'rgba(220, 38, 38, .3)';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.font = '800 ' + Math.round( width * 0.25 ) + 'px Arial, Helvetica, sans-serif';
		for ( let i = 0; i < marks; i++ ) {
			ctx.save();
			ctx.translate( width / 2, c.height * ( i + 0.5 ) / marks );
			ctx.rotate( -Math.PI / 9 );
			ctx.fillText( 'SAMPLE', 0, 0, width * 1.02 );
			ctx.restore();
		}
		return { url: c.toDataURL( 'image/webp', 0.8 ), width: c.width, height: c.height };
	}, { png, width: design === 'thermal' ? 570 : 900 } );
	fs.writeFileSync( path.join( OUT, slug + '.webp' ), Buffer.from( result.url.split( ',' )[1], 'base64' ) );
	await context.close();
	return slug + ': ' + result.width + ' x ' + result.height;
}

( async () => {
	const slugs = process.argv.length > 2 ? process.argv.slice( 2 ) : Object.keys( samples );
	fs.mkdirSync( OUT, { recursive: true } );
	const browser = await chromium.launch();
	for ( let i = 0; i < slugs.length; i += 3 ) {
		( await Promise.all( slugs.slice( i, i + 3 ).map( ( s ) => make( browser, s ) ) ) ).forEach( ( line ) => console.log( line ) );
	}
	await browser.close();
} )().catch( ( err ) => {
	console.error( err );
	process.exit( 1 );
} );
