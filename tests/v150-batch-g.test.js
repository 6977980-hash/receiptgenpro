// Theme 1.5.0 (verified audit of 25 Dec 2026, batch G): the 58 mm thermal
// slip, the figures quoted under the sample receipts, and the worked
// examples on /methodology/. DOM tests use jsdom like tests/v1410-pdf-fit.test.js.
'use strict';

const test = require( 'node:test' );
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { execFileSync } = require( 'node:child_process' );
const rg = require( '../wp-content/themes/receiptgenpro/assets/js/receipt-generator.js' );
const samples = require( '../tools/sample-receipts-data.js' );

let JSDOM = null;
try {
	( { JSDOM } = require( 'jsdom' ) );
} catch ( e ) {
	if ( process.env.RF_REQUIRE_JSDOM ) {
		throw e;
	}
}
const skip = JSDOM ? false : 'jsdom is not installed';
const THEME = path.join( __dirname, '../wp-content/themes/receiptgenpro' );
const near = ( a, b ) => assert.ok( Math.abs( a - b ) < 1e-6, a + ' is not ' + b );

// Opens a generator page. `saved` is the design kept from an earlier visit.
// The stand-in canvas fits one page, as jsdom has no canvas to split it.
function open( slug, { saved = '', canvas = { width: 506, height: 506 } } = {} ) {
	const page = JSON.parse( execFileSync( 'php', [ path.join( __dirname, 'php/render-generator.php' ), slug ], { encoding: 'utf8' } ) );
	const w = new JSDOM( '<!doctype html><html><head></head><body>' + page.html + '</body></html>', {
		url: 'https://example.com/' + slug + '/',
		runScripts: 'outside-only',
		pretendToBeVisual: true
	} ).window;
	w.rfReceipt = page.data;
	w.TextEncoder = TextEncoder;
	w.document.getElementById( 'rf-qr' ).checked = false;
	if ( saved ) {
		w.localStorage.setItem( 'rgp-design', saved );
	}
	w.HTMLAnchorElement.prototype.click = function () {};
	w.alert = ( msg ) => {
		throw new Error( 'alert: ' + msg );
	};
	w.exports = [];
	w.pdfs = [];
	w.html2canvas = ( el, opts ) => {
		w.exports.push( { width: opts.width, className: el.className } );
		return Promise.resolve( { width: canvas.width, height: canvas.height, toDataURL: () => 'data:image/jpeg;base64,AAAA' } );
	};
	w.jspdf = {
		jsPDF: function ( opts ) {
			const doc = { formats: [ opts.format ], images: [], saved: false };
			w.pdfs.push( doc );
			return {
				addImage: ( data, type, ...box ) => doc.images.push( box ),
				addPage: ( format ) => doc.formats.push( format ),
				splitTextToSize: ( lines ) => lines,
				setProperties() {}, setFont() {}, setFontSize() {}, text() {},
				save() {
					doc.saved = true;
				}
			};
		}
	};
	w.document.addEventListener( 'DOMContentLoaded', ( e ) => {
		if ( e.isTrusted ) {
			e.stopImmediatePropagation();
		}
	} );
	w.eval( fs.readFileSync( path.join( THEME, 'assets/js/receipt-generator.js' ), 'utf8' ) );
	w.document.dispatchEvent( new w.Event( 'DOMContentLoaded' ) );
	return w;
}

const $ = ( w, id ) => w.document.getElementById( id );
function set( w, el, value ) {
	el.value = value;
	assert.equal( el.value, String( value ), el.id + ' takes ' + value );
	el.dispatchEvent( new w.Event( 'input', { bubbles: true } ) );
	el.dispatchEvent( new w.Event( 'change', { bubbles: true } ) );
}
function pickDesign( w, key ) {
	const radio = w.document.querySelector( 'input[name="rf-design"][value="' + key + '"]' );
	radio.checked = true;
	radio.dispatchEvent( new w.Event( 'change', { bubbles: true } ) );
}
function fill( w, slug ) {
	const { fields, items } = samples[ slug ];
	Object.keys( fields ).forEach( ( id ) => set( w, $( w, id ), fields[ id ] ) );
	const rows = () => w.document.querySelectorAll( '.rf-item-row' );
	while ( rows().length < items.length ) {
		$( w, 'rf-add-item' ).click();
	}
	items.forEach( ( it, i ) => [ '.rf-item-name', '.rf-item-qty', '.rf-item-price' ].forEach( ( sel, n ) => set( w, rows()[ i ].querySelector( sel ), it[ n ] ) ) );
}
async function until( ok, what ) {
	for ( let i = 0; i < 200 && ! ok(); i++ ) {
		await new Promise( ( r ) => setTimeout( r, 5 ) );
	}
	assert.ok( ok(), what );
}
async function pdf( w, button = 'rf-download-pdf' ) {
	const before = w.pdfs.length;
	$( w, button ).click();
	await until( () => w.pdfs.length > before && w.pdfs[ w.pdfs.length - 1 ].saved, 'the PDF was saved' );
	return w.pdfs[ w.pdfs.length - 1 ];
}
const rowsOf = ( w ) => Array.from( w.document.querySelectorAll( '#rf-receipt-preview tr' ), ( tr ) => Array.from( tr.children, ( c ) => c.textContent ) );

// ---- 58 mm slip ------------------------------------------------------------------

test( 'roll sizes and the saved design', () => {
	assert.deepEqual( rg.slipSize( '58' ), { roll: 58, print: 48, px: 253 } );
	assert.deepEqual( rg.slipSize( '80' ), { roll: 80, print: 72, px: 380 } );
	assert.equal( rg.slipSize( '' ).roll, 80 );
	near( Math.round( 10 * 253 / 48 ), Math.round( 10 * 380 / 72 ) ); // the same text size on paper
	assert.deepEqual( rg.parseDesign( 'thermal-58' ), { design: 'thermal', slip: '58' } );
	assert.deepEqual( rg.parseDesign( 'thermal' ), { design: 'thermal', slip: '80' } );
	assert.deepEqual( rg.parseDesign( 'modern' ), { design: 'modern', slip: '80' } );
	assert.deepEqual( rg.parseDesign( 'modern-58' ), { design: 'modern', slip: '80' } );
	assert.equal( rg.parseDesign( null ).design, '' );
} );

test( 'the roll width shows with the Thermal Slip only and is kept with the design', { skip }, () => {
	const w = open( 'hardware-store-receipt' );
	const shown = () => [ ! $( w, 'rf-slip-box' ).hidden, ! $( w, 'rf-paper-box' ).hidden ];
	const preview = $( w, 'rf-receipt-preview' );
	assert.deepEqual( shown(), [ false, true ] );
	pickDesign( w, 'thermal' );
	assert.deepEqual( shown(), [ true, false ] );
	assert.equal( w.localStorage.getItem( 'rgp-design' ), 'thermal' );
	assert.ok( ! preview.classList.contains( 'rf-slip-58' ), '80 mm by default' );
	set( w, $( w, 'rf-slip-size' ), '58' );
	assert.ok( preview.classList.contains( 'rf-slip-58' ) );
	assert.equal( w.localStorage.getItem( 'rgp-design' ), 'thermal-58' );
	pickDesign( w, 'modern' );
	assert.deepEqual( shown(), [ false, true ] );
	assert.ok( ! preview.classList.contains( 'rf-slip-58' ) );
	assert.equal( w.localStorage.getItem( 'rgp-design' ), 'modern' );
	assert.deepEqual( Object.keys( w.localStorage ).filter( ( k ) => ! /^rgp-(design|last)/.test( k ) ), [], 'no new storage key' );

	const again = open( 'hardware-store-receipt', { saved: 'thermal-58' } );
	assert.equal( $( again, 'rf-slip-size' ).value, '58' );
	assert.ok( $( again, 'rf-receipt-preview' ).classList.contains( 'rf-slip-58' ) );
	const unknown = open( 'hardware-store-receipt', { saved: 'nope-58' } );
	assert.ok( $( unknown, 'rf-receipt-preview' ).classList.contains( 'rf-design-classic' ) );
} );

test( 'a 58 mm slip has the item name above its numbers; 80 mm is as before', { skip }, () => {
	const w = open( 'hardware-store-receipt', { saved: 'thermal-58' } );
	fill( w, 'hardware-store-receipt' );
	const totals = $( w, 'rf-receipt-preview' ).querySelector( '.rf-receipt-totals' ).textContent;
	assert.deepEqual( rowsOf( w ), [
		[ 'Description' ], [ 'Qty', 'Price', 'Total' ],
		[ 'SKU 10442 Wood screws (box)' ], [ '3', '$6.49', '$19.47' ],
		[ 'SKU 20881 Paint roller' ], [ '1', '$8.99', '$8.99' ]
	] );
	set( w, $( w, 'rf-slip-size' ), '80' );
	assert.deepEqual( rowsOf( w ), [
		[ 'Description', 'Qty', 'Price', 'Total' ],
		[ 'SKU 10442 Wood screws (box)', '3', '$6.49', '$19.47' ],
		[ 'SKU 20881 Paint roller', '1', '$8.99', '$8.99' ]
	] );
	assert.equal( $( w, 'rf-receipt-preview' ).querySelector( '.rf-receipt-totals' ).textContent, totals, 'the same totals' );
} );

test( 'a year-end donation statement fits the 58 mm slip', { skip }, () => {
	const w = open( 'donation-receipt', { saved: 'thermal-58' } );
	set( w, $( w, 'rf-doc-mode' ), 'annual' );
	const row = w.document.querySelector( '.rf-item-row' );
	set( w, row.querySelector( '.rf-item-name' ), 'Monthly gift' );
	set( w, row.querySelector( '.rf-item-price' ), '50' );
	set( w, row.querySelector( '.rf-item-date' ), '2026-02-03' );
	assert.deepEqual( rowsOf( w ).slice( 0, 4 ), [ [ 'Description' ], [ 'Date', 'Amount' ], [ 'Monthly gift' ], [ '02/03/2026', '$50.00' ] ] );
} );

test( 'PDF pages and exports are as wide as the roll', { skip }, async () => {
	const w = open( 'hardware-store-receipt', { saved: 'thermal-58' } );
	fill( w, 'hardware-store-receipt' );
	let doc = await pdf( w );
	assert.equal( doc.formats[0][0], 58 );
	near( doc.formats[0][1], 506 * 48 / 506 + 8 );
	assert.deepEqual( doc.images[0].slice( 0, 3 ), [ 5, 4, 48 ] );
	assert.equal( w.exports[0].width, 253 );
	assert.match( w.exports[0].className, /rf-slip-58/ );

	await until( () => $( w, 'rf-download-pdf' ).getAttribute( 'aria-busy' ) !== 'true', 'the button is free' );
	set( w, $( w, 'rf-slip-size' ), '80' );
	doc = await pdf( w );
	assert.equal( doc.formats[0][0], 80 );
	near( doc.formats[0][1], 506 * 72 / 506 + 8 );
	assert.deepEqual( doc.images[0].slice( 0, 3 ), [ 4, 4, 72 ] );
	assert.equal( w.exports[1].width, 380 );

	await until( () => $( w, 'rf-download-pdf' ).getAttribute( 'aria-busy' ) !== 'true', 'the button is free' );
	pickDesign( w, 'classic' );
	doc = await pdf( w );
	assert.equal( doc.formats[0], 'letter', 'other designs keep the paper size' );
	assert.equal( w.exports[2].width, 800 );
} );

test( 'several monthly receipts use the 58 mm roll', { skip }, async () => {
	const w = open( 'hra-rent-receipt', { saved: 'thermal-58' } );
	fill( w, 'hra-rent-receipt' );
	set( w, $( w, 'rf-months-from' ), '2026-04' );
	set( w, $( w, 'rf-months-to' ), '2026-06' );
	const doc = await pdf( w, 'rf-download-months' );
	assert.deepEqual( doc.formats.map( ( f ) => f[0] ), [ 58, 58, 58 ] );
} );

test( 'Ctrl+P prints on a page as wide as the roll', { skip }, () => {
	const w = open( 'hardware-store-receipt', { saved: 'thermal-58' } );
	const css = () => {
		w.dispatchEvent( new w.Event( 'beforeprint' ) );
		const text = w.document.head.textContent;
		w.dispatchEvent( new w.Event( 'afterprint' ) );
		return text;
	};
	assert.match( css(), /size: 58mm \d+mm; margin: 4mm 5mm;/ );
	set( w, $( w, 'rf-slip-size' ), '80' );
	assert.match( css(), /size: 80mm \d+mm; margin: 4mm 4mm;/ );
	pickDesign( w, 'classic' );
	assert.equal( css(), '' );
} );

// ---- Sample receipts -------------------------------------------------------------

test( 'every amount quoted under a sample is on that receipt', { skip }, () => {
	const php = 'define("ABSPATH","/");require $argv[1];echo json_encode(rf_sample_receipts());';
	const texts = JSON.parse( execFileSync( 'php', [ '-r', php, path.join( THEME, 'inc/sample-receipts.php' ) ], { encoding: 'utf8' } ) );
	assert.deepEqual( Object.keys( texts ), Object.keys( samples ) );
	Object.keys( texts ).forEach( ( slug ) => {
		const w = open( slug, { saved: samples[ slug ].design } );
		fill( w, slug );
		const receipt = $( w, 'rf-receipt-preview' ).textContent;
		const amounts = texts[ slug ][3].match( /[$₹][\d,]+\.\d\d/g );
		assert.ok( amounts, slug + ' quotes an amount' );
		amounts.forEach( ( a ) => assert.ok( receipt.includes( a ), slug + ': ' + a ) );
		assert.match( receipt, /SAMPLE-1001/ );
		assert.match( samples[ slug ].fields['rf-business-name'], /Example|Sample/ );
		w.close();
	} );
} );

// ---- Methodology page --------------------------------------------------------------

test( 'the worked examples are what the generator calculates', () => {
	const html = fs.readFileSync( path.join( THEME, 'page-methodology.php' ), 'utf8' );
	const amounts = ( id ) => html.split( 'id="' + id + '"' )[1].split( '</table>' )[0].match( /<td>(?:<strong>)?-?\$[\d.]+(?=<\/)/g ).map( ( s ) => s.replace( /<[^>]+>/g, '' ) );
	const usd = ( cents ) => '$' + rg.formatAmount( cents, 'USD' );
	const line = rg.lineCents( 3, 19.99 );
	const added = rg.calcTotals( line, 10, 'percent', [ 7.5, 5 ], 0, false );
	assert.deepEqual( amounts( 'rf-example-added' ), [ usd( line ), '-' + usd( added.discountCents ), usd( added.taxCents[0] ), usd( added.taxCents[1] ), usd( added.totalCents ) ] );
	assert.equal( added.totalCents, 6072 );
	const included = rg.calcTotals( line, 10, 'percent', [ 7.5, 5 ], 0, true );
	assert.deepEqual( amounts( 'rf-example-included' ), [ usd( included.totalCents ), usd( included.taxCents[0] ), usd( included.taxCents[1] ) ] );
	assert.equal( rg.lineCents( 0.5, 0.01 ), 1 );
	assert.equal( rg.toCents( 0.5 * 0.01 + 0.5 * 0.01 ), 1 );
	assert.ok( html.includes( '999,999,999,999.99' ) && rg.MAX_AMOUNT === 999999999999.99 );
	assert.ok( html.includes( 'up to ' + rg.MAX_MONTHS + ' monthly' ) );
	assert.deepEqual( [ 'USD', 'JPY', 'KWD' ].map( ( c ) => rg.currencyDecimals( c ) ), [ 2, 0, 3 ] );
	assert.equal( rg.calcTotals( 1000, 0, 'percent', [ 10 ], 500, false ).taxCents[0], 100, 'the tip is not taxed' );
} );
