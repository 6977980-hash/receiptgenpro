// Theme 1.4.10 (verified audit of 25 Dec 2026, batch E, N4): a receipt a
// little longer than its PDF page is made slightly smaller instead of
// leaving only its border or footer line on another page; longer receipts
// still split between rows. The DOM tests use jsdom like
// tests/v139-pdf-paper-text.test.js.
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
const THEME = path.join( ROOT, 'wp-content/themes/receiptgenpro' );
const JS = path.join( THEME, 'assets/js' );

function render( slug ) {
	const args = [ path.join( __dirname, 'php/render-generator.php' ) ];
	if ( slug ) {
		args.push( slug );
	}
	return JSON.parse( execFileSync( 'php', args, { encoding: 'utf8' } ) );
}

// Opens the generator with stand-ins for the cdnjs libraries. Each PDF
// made lands in w.pdfs: { format, pages, props, texts: [ { lines, x, y,
// opts, page } ], name }.
function openGenerator( { slug = '', before, qr = false } = {} ) {
	const page = render( slug );
	const dom = new JSDOM( '<!doctype html><html><head></head><body>' + page.html + '</body></html>', {
		url: 'https://example.com/' + ( slug ? slug + '/' : '' ),
		runScripts: 'outside-only',
		pretendToBeVisual: true
	} );
	const w = dom.window;
	w.rfReceipt = page.data;
	w.TextEncoder = TextEncoder; // every browser has it; jsdom doesn't
	w.files = [];
	w.pdfs = [];
	w.document.getElementById( 'rf-qr' ).checked = qr;
	w.HTMLAnchorElement.prototype.click = function () {
		w.files.push( this.download );
	};
	w.alert = ( msg ) => {
		throw new Error( 'alert: ' + msg );
	};
	w.canvasHeight = 900;
	w.html2canvas = () => Promise.resolve( { width: 1600, height: w.canvasHeight, toDataURL: () => 'data:image/png;base64,AAAA' } );
	w.jspdf = {
		jsPDF: function ( opts ) {
			const doc = { format: opts.format, pages: 1, props: null, texts: [], images: [], fontSize: 16 };
			w.pdfs.push( doc );
			return {
				addImage( data, type, x, y, width, height ) {
					doc.images.push( { x, y, width, height, page: doc.pages } );
				},
				addPage( format ) {
					assert.equal( format, doc.format, 'every page has the same size' );
					doc.pages++;
				},
				setProperties( p ) {
					doc.props = p;
				},
				setFont() {},
				setFontSize( s ) {
					doc.fontSize = s;
				},
				splitTextToSize: ( lines ) => lines,
				text( lines, x, y, o ) {
					doc.texts.push( { lines, x, y, opts: o, page: doc.pages, size: doc.fontSize } );
				},
				save( name ) {
					doc.name = name;
					w.files.push( name );
				}
			};
		}
	};
	w.qrcode = () => ( { addData() {}, make() {}, getModuleCount: () => 41, createDataURL: () => 'data:image/gif;base64,AAAA' } );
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

function type( w, id, value ) {
	const el = w.document.getElementById( id );
	el.value = value;
	el.dispatchEvent( new w.Event( 'input', { bubbles: true } ) );
}

const select = ( w, id, value ) => {
	const el = w.document.getElementById( id );
	el.value = value;
	el.dispatchEvent( new w.Event( 'change', { bubbles: true } ) );
};

function item( w, n, name, qty, price ) {
	const row = w.document.querySelectorAll( '.rf-item-row' )[ n ];
	row.querySelector( '.rf-item-name' ).value = name;
	row.querySelector( '.rf-item-qty' ).value = qty;
	row.querySelector( '.rf-item-price' ).value = price;
	row.querySelector( '.rf-item-price' ).dispatchEvent( new w.Event( 'input', { bubbles: true } ) );
}

async function downloadPdf( w ) {
	const count = w.pdfs.length;
	w.document.getElementById( 'rf-download-pdf' ).click();
	for ( let i = 0; i < 100 && ! ( w.pdfs.length > count && w.pdfs[ count ].name ); i++ ) {
		await new Promise( ( r ) => setTimeout( r, 5 ) );
	}
	assert.ok( w.pdfs[ count ] && w.pdfs[ count ].name, 'a PDF was saved' );
	await new Promise( ( r ) => setTimeout( r, 5 ) );
	return w.pdfs[ count ];
}

// The generator with `height` px of receipt (800 px wide, drawn at 2x) in
// `design`, as the browser export measures it.
async function pdfOf( design, paper, height, before ) {
	const w = openGenerator( { slug: 'payment-receipt', before } );
	const radio = w.document.querySelector( 'input[name="rf-design"][value="' + design + '"]' );
	radio.checked = true;
	radio.dispatchEvent( new w.Event( 'change', { bubbles: true } ) );
	type( w, 'rf-business-name', 'Synthetic Test Co' );
	item( w, 0, 'Test item', '3', '19.99' );
	select( w, 'rf-paper-size', paper );
	w.canvasHeight = height * 2;
	// Pages of a split receipt are drawn on their own canvas.
	w.HTMLCanvasElement.prototype.getContext = () => ( { fillRect() {}, drawImage() {} } );
	w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/jpeg;base64,AAAA';
	return downloadPdf( w );
}

const near = ( a, b, label ) => assert.ok( Math.abs( a - b ) < 0.2, label + ': ' + a + ' is not ' + b );

// ---- Slices ------------------------------------------------------------------

test( 'N4: a receipt up to 9 % too long stays in one piece, a longer one is cut between rows', () => {
	assert.deepEqual( rg.fitSlices( 900, 1000, [ 800 ] ), [ [ 0, 900 ] ] );
	assert.deepEqual( rg.fitSlices( 1000, 1000, [ 950 ] ), [ [ 0, 1000 ] ] );
	assert.deepEqual( rg.fitSlices( 1011, 1000, [ 950 ] ), [ [ 0, 1011 ] ] );
	assert.deepEqual( rg.fitSlices( 1090, 1000, [ 950 ] ), [ [ 0, 1090 ] ] );
	assert.deepEqual( rg.fitSlices( 1091, 1000, [ 950 ] ), [ [ 0, 950 ], [ 950, 1091 ] ] );
} );

test( 'N4: a long receipt splits as before unless a page is saved', () => {
	const rows = Array.from( { length: 60 }, ( x, i ) => 200 + i * 40 );
	assert.deepEqual( rg.fitSlices( 2500, 1000, rows ), rg.pageSlices( 2500, 1000, rows ) );
	// Rows to 2920, then 60 px of footer and border: 3 pages, not 4.
	const long = [ 900, 1000, 1900, 2000, 2900, 2950 ];
	assert.equal( rg.pageSlices( 3040, 1000, long ).length, 4 );
	const fitted = rg.fitSlices( 3040, 1000, long );
	assert.equal( fitted.length, 3 );
	assert.equal( fitted[ 2 ][ 1 ], 3040 );
	fitted.forEach( ( s ) => assert.ok( s[ 1 ] - s[ 0 ] <= 1090 ) );
} );

test( 'N4: nothing is lost or repeated at any length', () => {
	for ( let total = 100; total < 5000; total += 37 ) {
		const breaks = [];
		for ( let b = 90; b < total - 92; b += 38 ) {
			breaks.push( b );
		}
		breaks.push( total - 92 ); // the last row; Formal has 92 px after it
		const out = rg.fitSlices( total, 1059, breaks );
		assert.equal( out[ 0 ][ 0 ], 0 );
		assert.equal( out[ out.length - 1 ][ 1 ], total );
		out.forEach( ( s, i ) => assert.ok( ! i || s[ 0 ] === out[ i - 1 ][ 1 ] ) );
		assert.ok( out.length === 1 || out[ out.length - 1 ][ 0 ] < total - 92, total + ' px: the last page has more than the border' );
	}
} );

// ---- Pages per design and paper -------------------------------------------------

const DESIGNS = [ 'classic', 'modern', 'minimal', 'bold', 'formal', 'compact', 'stripe' ];
// px a page holds at 800 px wide: Letter 1059, A4 1166.
const CASES = [
	[ 'letter', 1000, 1 ], [ 'letter', 1071, 1 ], [ 'letter', 1143, 1 ], [ 'letter', 1300, 2 ], [ 'letter', 2700, 3 ],
	[ 'a4', 1143, 1 ], [ 'a4', 1179, 1 ], [ 'a4', 1260, 1 ], [ 'a4', 1400, 2 ]
];

DESIGNS.forEach( ( design ) => {
	test( 'N4: page counts on Letter and A4, ' + design, { skip }, async () => {
		for ( const [ paper, height, pages ] of CASES ) {
			const doc = await pdfOf( design, paper, height );
			assert.equal( doc.format, paper );
			assert.equal( doc.pages, pages, design + ' ' + paper + ' ' + height + ' px' );
		}
	} );
} );

test( 'N4: a shrunk receipt fills the page height, is centered and keeps its shape; its text follows', { skip }, async () => {
	const doc = await pdfOf( 'formal', 'letter', 1143 );
	const [ img ] = doc.images;
	near( img.height, 259.4, 'height' );
	near( img.width / img.height, 800 / 1143, 'shape' );
	near( img.x + img.width / 2, 215.9 / 2, 'center' );
	assert.equal( img.y, 10 );
	assert.equal( doc.texts[ 0 ].x, img.x );
} );

test( 'N4: a receipt that fits keeps the full width', { skip }, async () => {
	const [ img ] = ( await pdfOf( 'formal', 'letter', 1000 ) ).images;
	assert.equal( img.x, 10 );
	assert.equal( img.width, 195.9 );
} );

test( 'N4: the thermal slip is still one page as long as the receipt', { skip }, async () => {
	const doc = await pdfOf( 'thermal', 'letter', 4000 );
	assert.equal( doc.pages, 1 );
	assert.equal( doc.format[ 0 ], 80 );
	assert.equal( doc.images[ 0 ].width, 72 );
} );
