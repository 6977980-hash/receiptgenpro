// Theme 1.6.2: a monthly HRA PDF doesn't repeat the number of a single
// receipt downloaded before it, the PDF's hidden text keeps the lines of
// the business address apart, and /receipt-templates/ has a refund receipt
// card. DOM tests with jsdom like tests/v147-two-tabs.test.js; without it
// they are skipped, unless RF_REQUIRE_JSDOM is set.
'use strict';

const test = require( 'node:test' );
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { execFileSync } = require( 'node:child_process' );
const rg = require( '../wp-content/themes/receiptgenpro/assets/js/receipt-generator.js' );

let JSDOM = null;
try {
	( { JSDOM } = require( 'jsdom' ) );
} catch ( e ) {
	if ( process.env.RF_REQUIRE_JSDOM ) {
		throw e;
	}
}
const skip = JSDOM ? false : 'jsdom is not installed';

const ROOT = path.join( __dirname, '..' );
const JS = path.join( ROOT, 'wp-content/themes/receiptgenpro/assets/js' );
const LAST_NUMBER_KEY = 'rgp-last-receipt-number';

function render( slug, embed ) {
	const args = [ path.join( __dirname, 'php/render-generator.php' ) ];
	if ( slug ) {
		args.push( slug );
	}
	if ( embed ) {
		args.push( 'embed' );
	}
	return JSON.parse( execFileSync( 'php', args, { encoding: 'utf8' } ) );
}

// As in tests/v147-two-tabs.test.js.
function openGenerator( { slug = '', embed = false, before, qr = false, local = {}, session = {} } = {} ) {
	const page = render( slug, embed );
	const at = embed ? 'embed/' + slug + '/' : ( slug ? slug + '/' : '' );
	const dom = new JSDOM( '<!doctype html><html><head></head><body>' + page.html + '</body></html>', {
		url: 'https://example.com/' + at,
		runScripts: 'outside-only',
		pretendToBeVisual: true
	} );
	const w = dom.window;
	w.rfReceipt = page.data;
	w.TextEncoder = TextEncoder; // every browser has it; jsdom doesn't
	w.files = [];
	w.qrTexts = [];
	w.drawn = []; // the text of each receipt that was exported
	w.alerts = [];
	w.document.getElementById( 'rf-qr' ).checked = qr;
	Object.keys( local ).forEach( ( k ) => w.localStorage.setItem( k, local[ k ] ) );
	Object.keys( session ).forEach( ( k ) => w.sessionStorage.setItem( k, session[ k ] ) );
	w.HTMLAnchorElement.prototype.click = function () {
		w.files.push( this.download );
	};
	w.alert = ( msg ) => {
		w.alerts.push( msg );
	};
	const canvas = { width: 1600, height: 900, toDataURL: () => 'data:image/png;base64,AAAA' };
	w.html2canvas = ( node ) => {
		w.drawn.push( node.textContent );
		return w.failExport ? Promise.reject( new Error( 'no canvas' ) ) : Promise.resolve( canvas );
	};
	w.jspdf = {
		jsPDF: function () {
			return { addImage() {}, addPage() {}, setProperties() {}, setFont() {}, setFontSize() {}, splitTextToSize: ( l ) => l, text() {}, save( name ) {
				w.files.push( name );
			} };
		}
	};
	w.qrcode = () => ( {
		addData( text ) {
			w.qrTexts.push( text );
		},
		make() {},
		getModuleCount: () => 41,
		createDataURL: () => 'data:image/gif;base64,AAAA'
	} );
	if ( before ) {
		before( w );
	}
	// jsdom fires its own DOMContentLoaded a moment later, which would
	// run init() a second time.
	w.document.addEventListener( 'DOMContentLoaded', ( e ) => {
		if ( e.isTrusted ) {
			e.stopImmediatePropagation();
		}
	} );
	w.eval( fs.readFileSync( path.join( JS, 'receipt-generator.js' ), 'utf8' ) );
	w.document.dispatchEvent( new w.Event( 'DOMContentLoaded' ) );
	return w;
}

const $ = ( w, id ) => w.document.getElementById( id );
function type( w, id, value ) {
	const el = $( w, id );
	el.value = value;
	el.dispatchEvent( new w.Event( 'input', { bubbles: true } ) );
}
function item( w, n, name, qty, price ) {
	const row = w.document.querySelectorAll( '.rf-item-row' )[ n ];
	row.querySelector( '.rf-item-name' ).value = name;
	row.querySelector( '.rf-item-qty' ).value = qty;
	row.querySelector( '.rf-item-price' ).value = price;
	row.querySelector( '.rf-item-price' ).dispatchEvent( new w.Event( 'input', { bubbles: true } ) );
}
async function download( w, id ) {
	const count = w.files.length;
	$( w, id ).click();
	for ( let i = 0; i < 100 && w.files.length === count; i++ ) {
		await new Promise( ( r ) => setTimeout( r, 5 ) );
	}
	assert.equal( w.files.length, count + 1, id + ' gave a file' );
	await new Promise( ( r ) => setTimeout( r, 5 ) );
	return w.files[ w.files.length - 1 ];
}
const text = ( w ) => $( w, 'rf-receipt-preview' ).textContent;
const number = ( w ) => $( w, 'rf-receipt-number' ).value;
const last = ( w ) => w.localStorage.getItem( LAST_NUMBER_KEY );

function openHra( local = {} ) {
	const w = openGenerator( { slug: 'hra-rent-receipt', local } );
	type( w, 'rf-business-name', 'Ramesh Kumar' );
	item( w, 0, 'House rent', '1', '9000' );
	type( w, 'rf-months-from', '2026-04' );
	type( w, 'rf-months-to', '2026-06' );
	return w;
}
const months = ( w ) => $( w, 'rf-months-progress' ).textContent;

test( 'monthly receipts start after a single receipt downloaded before them', { skip }, async () => {
	const w = openHra();
	assert.equal( await download( w, 'rf-download-png' ), 'receipt-1001.png' );
	await download( w, 'rf-download-months' );
	assert.match( months( w ), /numbers 1002 to 1004/ );
	assert.deepEqual( w.drawn.map( ( t ) => /#: (\d+)/.exec( t )[ 1 ] ), [ '1001', '1002', '1003', '1004' ] );
	assert.equal( last( w ), '1004' );
	assert.equal( number( w ), '1005' );
	await download( w, 'rf-download-months' );
	assert.match( months( w ), /numbers 1005 to 1007/ );
} );

test( 'the same with a typed number, and after another tab went on', { skip }, async () => {
	const w = openHra();
	type( w, 'rf-receipt-number', 'RENT-0007' );
	await download( w, 'rf-download-pdf' );
	await download( w, 'rf-download-months' );
	assert.match( months( w ), /numbers RENT-0008 to RENT-0010/ );

	const v = openHra();
	await download( v, 'rf-download-png' );
	v.localStorage.setItem( LAST_NUMBER_KEY, '1005' );
	await download( v, 'rf-download-months' );
	assert.match( months( v ), /numbers 1006 to 1008/ );
} );

test( 'with no single receipt before them, monthly receipts start at the number in the field', { skip }, async () => {
	const w = openHra();
	await download( w, 'rf-download-months' );
	assert.match( months( w ), /numbers 1001 to 1003/ );
	const v = openHra();
	type( v, 'rf-receipt-number', '2050' );
	await download( v, 'rf-download-months' );
	assert.match( months( v ), /numbers 2050 to 2052/ );
} );

test( 'a monthly PDF that fails gives its numbers back; the single receipt keeps its own', { skip }, async () => {
	const w = openHra();
	await download( w, 'rf-download-png' );
	w.console.error = () => {};
	w.failExport = true;
	$( w, 'rf-download-months' ).click();
	for ( let i = 0; i < 100 && ! w.alerts.length; i++ ) {
		await new Promise( ( r ) => setTimeout( r, 5 ) );
	}
	await new Promise( ( r ) => setTimeout( r, 5 ) );
	assert.equal( w.alerts.length, 1 );
	assert.equal( last( w ), '1001' );
	assert.equal( number( w ), '1001' );
	w.failExport = false;
	assert.equal( await download( w, 'rf-download-pdf' ), 'receipt-1001.pdf' );
	await download( w, 'rf-download-months' );
	assert.match( months( w ), /numbers 1002 to 1004/ );
} );

test( 'the hidden text of the PDF keeps the address lines apart', { skip }, () => {
	const w = openGenerator( { slug: 'cash-receipt' } );
	type( w, 'rf-business-name', 'Tea & Co' );
	type( w, 'rf-business-address', '12 Mall Road\nLeeds\n\nLS1 4AB' );
	const lines = rg.pdfTextLines( $( w, 'rf-receipt-preview' ), '$', 'USD' );
	const at = lines.indexOf( '12 Mall Road' );
	assert.ok( at > 0, lines.join( '\n' ) );
	assert.deepEqual( lines.slice( at - 1, at + 3 ), [ 'Tea & Co', '12 Mall Road', 'Leeds', 'LS1 4AB' ] );
	assert.ok( lines.some( ( l ) => /#: 1001$/.test( l ) ), 'the details keep their label and value on one line' );
} );

test( 'every receipt type has a card on /receipt-templates/', () => {
	const theme = path.join( ROOT, 'wp-content/themes/receiptgenpro' );
	const hub = fs.readFileSync( path.join( theme, 'page-receipt-templates.php' ), 'utf8' );
	const groups = hub.slice( hub.indexOf( '$rf_groups = array(' ), hub.indexOf( '?>' ) );
	const slugs = fs.readFileSync( path.join( theme, 'inc/category-data.php' ), 'utf8' ).match( /^\t\t'[a-z-]+' => array\($/gm ).map( ( l ) => l.split( "'" )[ 1 ] ).filter( ( s ) => /-(receipt|form)$/.test( s ) );
	assert.equal( slugs.length, 18, slugs.join() );
	slugs.forEach( ( s ) => assert.equal( groups.split( "'" + s + "'" ).length, 2, s ) );
} );
