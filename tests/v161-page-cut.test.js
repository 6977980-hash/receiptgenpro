// Theme 1.6.1: html2canvas draws text up to 6 px below its box, so a PDF
// page is cut a little under a text block, not at its bottom edge, where the
// cut ran through "Amount received in words" or "Authorized Signature".
// The DOM tests use jsdom like tests/v1410-pdf-fit.test.js.
'use strict';

const test = require( 'node:test' );
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { execFileSync } = require( 'node:child_process' );

let JSDOM = null;
try {
	( { JSDOM } = require( 'jsdom' ) );
} catch ( e ) {
	if ( process.env.RF_REQUIRE_JSDOM ) {
		throw e;
	}
}
const skip = JSDOM ? false : 'jsdom is not installed';
const THEME = path.join( __dirname, '..', 'wp-content/themes/receiptgenpro' );

// Downloads a construction receipt 1500 px long on Letter paper, where only
// `selector` has a bottom edge (at 900 px) a page can end at. Returns the
// height of the first page in px of the receipt.
async function firstPage( selector ) {
	const page = JSON.parse( execFileSync( 'php', [ path.join( __dirname, 'php/render-generator.php' ), 'construction-receipt' ], { encoding: 'utf8' } ) );
	const dom = new JSDOM( '<!doctype html><html><head></head><body>' + page.html + '</body></html>', {
		url: 'https://example.com/construction-receipt/',
		runScripts: 'outside-only',
		pretendToBeVisual: true
	} );
	const w = dom.window;
	const heights = [];
	let saved = false;
	w.rfReceipt = page.data;
	w.TextEncoder = TextEncoder; // every browser has it; jsdom doesn't
	w.document.getElementById( 'rf-qr' ).checked = false;
	w.alert = ( msg ) => {
		throw new Error( 'alert: ' + msg );
	};
	w.html2canvas = () => Promise.resolve( { width: 1600, height: 3000, toDataURL: () => 'data:image/png;base64,AAAA' } );
	w.jspdf = {
		jsPDF: function () {
			return {
				addImage() {}, addPage() {}, setProperties() {}, setFont() {}, setFontSize() {}, text() {},
				splitTextToSize: ( lines ) => lines,
				save() {
					saved = true;
				}
			};
		}
	};
	w.HTMLCanvasElement.prototype.getContext = () => ( { fillRect() {}, drawImage() {} } );
	w.HTMLCanvasElement.prototype.toDataURL = function () {
		heights.push( this.height );
		return 'data:image/jpeg;base64,AAAA';
	};
	w.Element.prototype.getBoundingClientRect = function () {
		return { top: 0, left: 0, right: 0, width: 0, height: 0, bottom: this.matches( selector ) ? 900 : 0 };
	};
	w.document.addEventListener( 'DOMContentLoaded', ( e ) => {
		if ( e.isTrusted ) {
			e.stopImmediatePropagation(); // jsdom's own, a moment later
		}
	} );
	w.eval( fs.readFileSync( path.join( THEME, 'assets/js/receipt-generator.js' ), 'utf8' ) );
	w.document.dispatchEvent( new w.Event( 'DOMContentLoaded' ) );
	const set = ( el, value ) => {
		el.value = value;
		el.dispatchEvent( new w.Event( 'input', { bubbles: true } ) );
	};
	set( w.document.getElementById( 'rf-business-name' ), 'Synthetic Test Co' );
	set( w.document.getElementById( 'rf-notes' ), 'Thank you' );
	set( w.document.querySelector( '.rf-item-name' ), 'Test item' );
	set( w.document.querySelector( '.rf-item-price' ), '19.99' );
	assert.ok( w.document.querySelector( '#rf-receipt-preview ' + selector ), selector + ' is on the receipt' );
	w.document.getElementById( 'rf-download-pdf' ).click();
	for ( let i = 0; i < 100 && ! saved; i++ ) {
		await new Promise( ( r ) => setTimeout( r, 5 ) );
	}
	assert.ok( saved, 'a PDF was saved' );
	return heights[ 0 ] / 2;
}

test( 'a page ends under the ink of a text block, not at the bottom of its box', { skip }, async () => {
	for ( const selector of [ '.rf-receipt-meta', '.rf-receipt-words', '.rf-receipt-notes', '.rf-receipt-signature' ] ) {
		assert.equal( await firstPage( selector ), 908, selector );
	}
	assert.equal( await firstPage( '.rf-receipt-totals > div' ), 903, 'between lines of the totals' );
} );

test( 'a page still ends right at the bottom of a table row', { skip }, async () => {
	assert.equal( await firstPage( 'tr' ), 900 );
} );

test( 'homepage: the Nonprofits text says the EIN is optional', () => {
	const text = fs.readFileSync( path.join( THEME, 'front-page.php' ), 'utf8' ).match( /<h3>Nonprofits<\/h3><p>(.*?)<\/p>/ )[ 1 ];
	assert.match( text, /\$250 or more/ );
	assert.match( text, /EIN is optional/ );
	assert.doesNotMatch( text, /with your EIN/ );
} );
