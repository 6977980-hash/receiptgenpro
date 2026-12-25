// Theme 1.4.7 (verified audit of 25 Dec 2026, batch B): the generator open
// in several tabs. "Forget saved details" in one tab stays forgotten (N1),
// and two tabs don't give two receipts the same number (N2). DOM tests with
// jsdom like tests/v140-profile-currencies.test.js; without it they are
// skipped, unless RF_REQUIRE_JSDOM is set.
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

const ROOT = path.join( __dirname, '..' );
const JS = path.join( ROOT, 'wp-content/themes/receiptgenpro/assets/js' );
const PROFILE_KEY = 'rgp-business-profile';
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

// As in tests/v140-profile-currencies.test.js, plus w.drawn and w.alerts.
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
const select = ( w, id, value ) => {
	const el = $( w, id );
	el.value = value;
	el.dispatchEvent( new w.Event( 'change', { bubbles: true } ) );
};
const check = ( w, id, on ) => {
	const el = $( w, id );
	el.checked = on;
	el.dispatchEvent( new w.Event( 'change', { bubbles: true } ) );
};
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
const tick = ( ms = 450 ) => new Promise( ( r ) => setTimeout( r, ms ) ); // saveFormSoon waits 400 ms
const profile = JSON.stringify( { v: 1, name: 'Ali Traders', address: '12 Mall Road', contact: '', taxIdLabel: 'NTN', taxId: '1234567-8', logo: null, currency: 'USD' } );

// Tabs of one browser: each jsdom window has its own localStorage, so every
// write is copied to the others, with the `storage` event a browser sends
// them. A tab with w.asleep gets the data but not the event.
function openTabs( slugs, local = {} ) {
	const tabs = [];
	const share = ( from, key, value ) => {
		tabs.filter( ( t ) => t && t !== from ).forEach( ( t ) => {
			const old = t.localStorage.getItem( key );
			if ( old === value ) {
				return;
			}
			if ( value === null ) {
				t.rawRemove( key );
			} else {
				t.rawSet( key, value );
			}
			if ( ! t.asleep ) {
				t.dispatchEvent( new t.StorageEvent( 'storage', { key, oldValue: old, newValue: value } ) );
			}
		} );
	};
	slugs.forEach( ( slug ) => {
		tabs.push( openGenerator( { slug, local, before( win ) {
			const proto = win.Storage.prototype;
			const { setItem, removeItem } = proto;
			win.rawSet = ( k, v ) => setItem.call( win.localStorage, k, v );
			win.rawRemove = ( k ) => removeItem.call( win.localStorage, k );
			proto.setItem = function ( k, v ) {
				setItem.call( this, k, v );
				if ( this === win.localStorage ) {
					share( win, k, String( v ) );
				}
			};
			proto.removeItem = function ( k ) {
				removeItem.call( this, k );
				if ( this === win.localStorage ) {
					share( win, k, null );
				}
			};
		} } ) );
	} );
	tabs.forEach( ( w, i ) => {
		type( w, 'rf-business-name', 'Shop ' + ( i + 1 ) );
		item( w, 0, 'Tea', '1', '3' );
	} );
	return tabs;
}

// ---- N1: "Forget saved details" ------------------------------------------------

test( 'N1: details forgotten in one tab are not saved again by another', { skip }, async () => {
	const [ a, b ] = openTabs( [ 'cash-receipt', 'rent-receipt' ], { [ PROFILE_KEY ]: profile } );
	await tick();
	assert.equal( $( a, 'rf-remember' ).checked, true );
	type( a, 'rf-tax-id', '999' ); // a save is still waiting when the other tab forgets
	$( b, 'rf-forget' ).click();
	assert.equal( $( a, 'rf-remember' ).checked, false );
	assert.equal( $( a, 'rf-forget' ).hidden, true );
	assert.equal( $( a, 'rf-remember-note' ).hidden, false );
	assert.match( $( a, 'rf-remember-note' ).textContent, /removed in another tab/ );
	assert.equal( $( a, 'rf-business-name' ).value, 'Shop 1', 'what is on screen stays' );
	type( a, 'rf-business-contact', '0300 1234567' );
	await tick();
	assert.equal( a.localStorage.getItem( PROFILE_KEY ), null );
	assert.equal( b.localStorage.getItem( PROFILE_KEY ), null );
	// Ticking the box again saves again.
	check( a, 'rf-remember', true );
	assert.equal( JSON.parse( a.localStorage.getItem( PROFILE_KEY ) ).name, 'Shop 1' );
	assert.equal( $( a, 'rf-remember-note' ).hidden, true );
} );

test( 'N1: a tab that missed the event does not save either; unticking and clearing site data count too', { skip }, async () => {
	const [ a, b ] = openTabs( [ '', '' ], { [ PROFILE_KEY ]: profile } );
	await tick();
	a.asleep = true;
	check( b, 'rf-remember', false );
	assert.equal( $( a, 'rf-remember' ).checked, true );
	type( a, 'rf-business-contact', 'x@example.com' );
	await tick();
	assert.equal( a.localStorage.getItem( PROFILE_KEY ), null );
	assert.equal( $( a, 'rf-remember' ).checked, false );

	const w = openGenerator( { local: { [ PROFILE_KEY ]: profile } } );
	w.localStorage.clear();
	w.dispatchEvent( new w.StorageEvent( 'storage', { key: null } ) );
	assert.equal( $( w, 'rf-remember' ).checked, false );
} );

test( 'N1: with no other tab, the box goes on saving', { skip }, async () => {
	const w = openGenerator( { local: { [ PROFILE_KEY ]: profile } } );
	w.dispatchEvent( new w.Event( 'focus' ) );
	type( w, 'rf-business-name', 'Ali and Sons' );
	await tick();
	assert.equal( JSON.parse( w.localStorage.getItem( PROFILE_KEY ) ).name, 'Ali and Sons' );
} );

// ---- N2: receipt numbers ---------------------------------------------------------

test( 'N2: two tabs give two numbers, and each keeps its own for every format', { skip }, async () => {
	const [ a, b ] = openTabs( [ 'cash-receipt', 'rent-receipt' ] );
	assert.equal( number( a ), '1001' );
	assert.equal( number( b ), '1001' );
	assert.equal( await download( a, 'rf-download-png' ), 'receipt-1001.png' );
	assert.equal( number( b ), '1002' );
	assert.match( text( b ), /#: 1002/ );
	assert.equal( $( b, 'rf-number-note' ).hidden, false );
	assert.match( $( b, 'rf-number-note' ).textContent, /Number 1001 was already used .* now 1002/ );
	assert.equal( $( a, 'rf-number-note' ).hidden, true );
	assert.equal( await download( b, 'rf-download-png' ), 'receipt-1002.png' );
	// The first receipt again, in another format: same number, and the
	// stored number doesn't go back.
	assert.equal( await download( a, 'rf-download-pdf' ), 'receipt-1001.pdf' );
	assert.equal( last( a ), '1002' );
	a.dispatchEvent( new a.Event( 'focus' ) );
	assert.equal( number( a ), '1001' );
	// The next receipt in the first tab skips the other tab's number.
	type( a, 'rf-client-name', 'Sara' );
	assert.equal( number( a ), '1003' );
	assert.equal( await download( a, 'rf-download-png' ), 'receipt-1003.png' );
	type( b, 'rf-client-name', 'Omar' );
	assert.equal( number( b ), '1004' );
} );

test( 'N2: a tab that missed the event catches up on focus, or just before the download', { skip }, async () => {
	const [ a, b, c ] = openTabs( [ '', '', '' ] );
	b.asleep = c.asleep = true;
	await download( a, 'rf-download-png' );
	assert.equal( number( b ), '1001' );
	b.dispatchEvent( new b.Event( 'focus' ) );
	assert.equal( number( b ), '1002' );
	assert.equal( await download( c, 'rf-download-png' ), 'receipt-1002.png' );
	assert.match( c.drawn[0], /#: 1002/, 'the number on the receipt is the one in the file name' );
	assert.equal( $( c, 'rf-number-note' ).hidden, false );
	assert.equal( await download( b, 'rf-download-png' ), 'receipt-1003.png' );
} );

test( 'N2: a typed number is kept, even below the last one', { skip }, async () => {
	const [ a, b ] = openTabs( [ '', '' ], { [ LAST_NUMBER_KEY ]: '1050' } );
	assert.equal( number( a ), '1051' );
	type( b, 'rf-receipt-number', '1020' );
	assert.equal( await download( a, 'rf-download-png' ), 'receipt-1051.png' );
	b.dispatchEvent( new b.Event( 'focus' ) );
	assert.equal( number( b ), '1020' );
	assert.equal( await download( b, 'rf-download-png' ), 'receipt-1020.png' );
	assert.equal( last( b ), '1020', 'the series goes on from the typed number' );
	type( b, 'rf-client-name', 'Sara' );
	assert.equal( number( b ), '1021' );
	assert.equal( number( a ), '1051' );
	// Another series doesn't move this one.
	const [ c, d ] = openTabs( [ '', '' ] );
	type( c, 'rf-receipt-number', 'INV-0100' );
	await download( c, 'rf-download-png' );
	assert.equal( number( d ), '1001' );
} );

test( 'N2: a failed download gives its number back', { skip }, async () => {
	const w = openGenerator( { local: { [ LAST_NUMBER_KEY ]: '1005' } } );
	type( w, 'rf-business-name', 'Shop' );
	item( w, 0, 'Tea', '1', '3' );
	w.console.error = () => {};
	w.failExport = true;
	$( w, 'rf-download-png' ).click();
	await tick( 50 );
	assert.equal( w.alerts.length, 1 );
	assert.equal( last( w ), '1005' );
	assert.equal( number( w ), '1006' );
	w.failExport = false;
	assert.equal( await download( w, 'rf-download-png' ), 'receipt-1006.png' );
	assert.equal( last( w ), '1006' );
} );

test( 'N2: monthly receipts start after the other tab, which starts after the last month', { skip }, async () => {
	const [ a, b ] = openTabs( [ 'hra-rent-receipt', 'cash-receipt' ] );
	type( a, 'rf-months-from', '2026-04' );
	type( a, 'rf-months-to', '2026-06' );
	a.asleep = true;
	await download( b, 'rf-download-png' );
	await download( a, 'rf-download-months' );
	assert.equal( a.drawn.length, 3 );
	[ '1002', '1003', '1004' ].forEach( ( n, i ) => assert.ok( a.drawn[ i ].includes( n ), 'month ' + ( i + 1 ) + ' is ' + n ) );
	assert.match( $( a, 'rf-months-progress' ).textContent, /numbers 1002 to 1004/ );
	assert.equal( last( b ), '1004' );
	assert.equal( number( a ), '1005' );
	type( b, 'rf-client-name', 'Sara' );
	assert.equal( number( b ), '1005' );
	assert.equal( await download( b, 'rf-download-png' ), 'receipt-1005.png' );
	assert.equal( await download( a, 'rf-download-png' ), 'receipt-1006.png' );
} );

test( 'N2: the numbers of a monthly PDF are taken while it is being made', { skip }, async () => {
	const [ a, b ] = openTabs( [ 'hra-rent-receipt', 'cash-receipt' ] );
	type( a, 'rf-months-from', '2026-04' );
	type( a, 'rf-months-to', '2026-06' );
	const draw = a.html2canvas;
	let go;
	const wait = new Promise( ( r ) => {
		go = r;
	} );
	a.html2canvas = ( node ) => wait.then( () => draw( node ) );
	$( a, 'rf-download-months' ).click();
	await tick( 20 );
	assert.equal( await download( b, 'rf-download-png' ), 'receipt-1004.png' );
	go();
	await tick( 100 );
	assert.match( $( a, 'rf-months-progress' ).textContent, /numbers 1001 to 1003/ );
	assert.equal( last( a ), '1004' );
	assert.equal( number( a ), '1005' );
	assert.match( text( a ), /1005/ );
} );
