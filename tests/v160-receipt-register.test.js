// Theme 1.6.0: the opt-in receipt register ("Keep a list of the receipts I
// download on this device") and its CSV file. DOM tests with jsdom like
// tests/v147-two-tabs.test.js; without it they are skipped, unless
// RF_REQUIRE_JSDOM is set.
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
const REGISTER_KEY = 'rgp-receipt-register';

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
	w.blobs = []; // the text of each CSV
	w.Blob = function ( parts ) {
		w.blobs.push( parts.join( '' ) );
	};
	w.URL.createObjectURL = () => 'blob:test';
	w.URL.revokeObjectURL = () => {};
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
const number = ( w ) => $( w, 'rf-receipt-number' ).value;
const tick = ( ms = 450 ) => new Promise( ( r ) => setTimeout( r, ms ) ); // saveFormSoon waits 400 ms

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

const register = ( w ) => JSON.parse( w.localStorage.getItem( REGISTER_KEY ) );
const rows = ( w ) => [ ...w.document.querySelectorAll( '#rf-register-list li' ) ];
const shown = ( w, id ) => ! $( w, id ).hidden;
const note = ( w ) => ( shown( w, 'rf-register-note' ) ? $( w, 'rf-register-note' ).textContent : '' );
const csv = ( w ) => {
	$( w, 'rf-register-csv' ).click();
	return w.blobs[ w.blobs.length - 1 ];
};
const row = ( over ) => Object.assign( { number: '1', date: '2026-12-01', doc: 'RECEIPT', business: 'Shop', client: 'Sara', currency: 'USD', dp: 2, subtotal: 100, discount: 0, tax: 0, inclusive: false, tip: 0, total: 100, paid: null, due: null, method: 'Cash', added: '2026-12-01' }, over );
const saved = ( list, on = true ) => ( { [ REGISTER_KEY ]: JSON.stringify( { v: 1, on, rows: list } ) } );
const HEADER = 'Receipt number,Receipt date,Document,From,Customer,Currency,Subtotal,Discount,Tax,Tax included in prices,Tip,Total,Amount paid,Balance due,Payment method,Added on';

function shop( options ) {
	const w = openGenerator( options );
	type( w, 'rf-business-name', 'Shop' );
	item( w, 0, 'Tea', '3', '19.99' );
	return w;
}

test( 'off by default: a download stores nothing', { skip }, async () => {
	const w = shop();
	assert.equal( $( w, 'rf-register-on' ).checked, false );
	assert.equal( shown( w, 'rf-register-panel' ), false );
	await download( w, 'rf-download-png' );
	assert.equal( w.localStorage.getItem( REGISTER_KEY ), null );
	assert.equal( shown( w, 'rf-register-panel' ), false );
} );

test( 'on: a download is added with the amounts of the receipt, and no private fields', { skip }, async () => {
	const w = shop();
	check( w, 'rf-register-on', true );
	assert.equal( shown( w, 'rf-register-empty' ), true );
	type( w, 'rf-client-name', 'Sara Khan' );
	type( w, 'rf-receipt-date', '2026-12-25' );
	type( w, 'rf-business-address', '12 Secret Road' );
	type( w, 'rf-tax-id', 'TAX-778899' );
	type( w, 'rf-notes', 'private note' );
	type( w, 'rf-discount', '10' );
	type( w, 'rf-tax-rate', '7.5' );
	type( w, 'rf-tax2-rate', '5' );
	await download( w, 'rf-download-pdf' );
	const list = register( w ).rows;
	assert.equal( list.length, 1 );
	const { added, ...r } = list[0];
	assert.match( added, /^\d{4}-\d\d-\d\d$/ );
	assert.deepEqual( r, { number: '1001', date: '2026-12-25', doc: 'RECEIPT', business: 'Shop', client: 'Sara Khan', currency: 'USD', dp: 2, subtotal: 5997, discount: 600, tax: 675, inclusive: false, tip: 0, total: 6072, paid: null, due: null, method: 'Cash' } );
	assert.doesNotMatch( w.localStorage.getItem( REGISTER_KEY ), /Secret|778899|private|Tea/ );
	assert.equal( shown( w, 'rf-register-empty' ), false );
	assert.equal( $( w, 'rf-register-count' ).textContent, 'Your list: 1 receipt' );
	assert.match( rows( w )[0].textContent, /1001 · USD 60\.72.*25 Dec 2026 · Sara Khan · RECEIPT/ );
	const file = csv( w );
	assert.equal( file, '\uFEFF' + HEADER + '\r\n1001,2026-12-25,RECEIPT,Shop,Sara Khan,USD,59.97,6.00,6.75,No,0.00,60.72,,,Cash,' + added + '\r\n' );
	assert.match( w.files[ w.files.length - 1 ], /^receipt-register-\d{4}-\d\d-\d\d\.csv$/ );
} );

test( 'another format of the same receipt is not added twice; a changed one is', { skip }, async () => {
	const w = shop();
	check( w, 'rf-register-on', true );
	await download( w, 'rf-download-pdf' );
	await download( w, 'rf-download-png' );
	await download( w, 'rf-download-jpg' );
	assert.equal( register( w ).rows.length, 1 );
	type( w, 'rf-client-name', 'Omar' );
	await download( w, 'rf-download-png' );
	assert.deepEqual( register( w ).rows.map( ( r ) => r.number ), [ '1001', '1002' ] );
	assert.match( rows( w )[0].textContent, /1002/, 'newest first' );
	// The same number, customer and date with a corrected amount.
	item( w, 0, 'Tea', '1', '5' );
	type( w, 'rf-receipt-number', '1002' );
	await download( w, 'rf-download-png' );
	assert.deepEqual( register( w ).rows.map( ( r ) => [ r.number, r.total ] ), [ [ '1001', 5997 ], [ '1002', 500 ] ] );
} );

test( 'a failed download adds nothing', { skip }, async () => {
	const w = shop();
	check( w, 'rf-register-on', true );
	w.console.error = () => {};
	w.failExport = true;
	$( w, 'rf-download-png' ).click();
	await tick( 50 );
	assert.equal( w.alerts.length, 1 );
	assert.deepEqual( register( w ), { v: 1, on: true, rows: [] } );
} );

test( 'what is typed while the file is being made does not get into the list', { skip }, async () => {
	const w = shop();
	check( w, 'rf-register-on', true );
	type( w, 'rf-client-name', 'Sara' );
	const draw = w.html2canvas;
	let go;
	const wait = new Promise( ( r ) => {
		go = r;
	} );
	w.html2canvas = ( node ) => wait.then( () => draw( node ) );
	$( w, 'rf-download-png' ).click();
	await tick( 20 );
	type( w, 'rf-client-name', 'Omar' );
	go();
	await tick( 50 );
	assert.deepEqual( register( w ).rows.map( ( r ) => r.client ), [ 'Sara' ] );
} );

test( 'amount paid, balance, tip, tax in the price, and decimals of the currency', { skip }, async () => {
	const w = shop( { slug: 'hotel-receipt' } );
	check( w, 'rf-register-on', true );
	select( w, 'rf-currency', 'KWD' );
	item( w, 0, 'Room', '1', '100' );
	type( w, 'rf-amount-paid', '40.125' );
	check( w, 'rf-tax-inclusive', true );
	type( w, 'rf-tax-rate', '25' );
	await download( w, 'rf-download-png' );
	assert.match( csv( w ), /,KWD,100\.000,0\.000,20\.000,Yes,0\.000,100\.000,40\.125,59\.875,/ );
	type( w, 'rf-amount-paid', '120' );
	select( w, 'rf-currency', 'JPY' );
	await download( w, 'rf-download-png' );
	assert.match( csv( w ), /,JPY,100,0,20,Yes,0,100,120,0,/ );

	const s = shop( { slug: 'salon-spa-receipt' } );
	check( s, 'rf-register-on', true );
	type( s, 'rf-tip', '5' );
	await download( s, 'rf-download-png' );
	assert.match( csv( s ), /,59\.97,0\.00,0\.00,,5\.00,64\.97,/ );
} );

test( 'refunds have the refund method; in-kind gifts and statements have none', { skip }, async () => {
	const w = shop( { slug: 'refund-receipt' } );
	check( w, 'rf-register-on', true );
	await download( w, 'rf-download-png' );
	const [ r ] = register( w ).rows;
	assert.equal( r.doc, 'REFUND RECEIPT' );
	assert.equal( r.method, $( w, 'rf-x-refund_method' ).value );
	const d = shop( { slug: 'donation-receipt' } );
	check( d, 'rf-register-on', true );
	select( d, 'rf-doc-mode', 'annual' );
	await download( d, 'rf-download-png' );
	assert.equal( register( d ).rows[0].doc, 'ANNUAL DONATION STATEMENT' );
	assert.equal( register( d ).rows[0].method, '' );
} );

test( 'monthly receipts: one row per month', { skip }, async () => {
	const w = shop( { slug: 'hra-rent-receipt' } );
	check( w, 'rf-register-on', true );
	type( w, 'rf-months-from', '2026-04' );
	type( w, 'rf-months-to', '2026-06' );
	type( w, 'rf-months-rent', '8000' );
	await download( w, 'rf-download-months' );
	assert.deepEqual( register( w ).rows.map( ( r ) => [ r.number, r.date, r.currency, r.total ] ), [
		[ '1001', '2026-04-01', 'INR', 800000 ], [ '1002', '2026-05-01', 'INR', 800000 ], [ '1003', '2026-06-01', 'INR', 800000 ]
	] );
	assert.match( rows( w )[0].textContent, /1003 · INR 8,000\.00/ );
} );

test( 'unticking keeps the list but adds nothing more', { skip }, async () => {
	const w = shop();
	check( w, 'rf-register-on', true );
	await download( w, 'rf-download-png' );
	check( w, 'rf-register-on', false );
	assert.match( note( w ), /stay until you delete/ );
	type( w, 'rf-client-name', 'Omar' );
	await download( w, 'rf-download-png' );
	assert.equal( register( w ).rows.length, 1 );
	assert.equal( register( w ).on, false );
	assert.equal( shown( w, 'rf-register-panel' ), true );
	// Ticked and unticked with no receipts leaves nothing behind.
	const e = openGenerator();
	check( e, 'rf-register-on', true );
	check( e, 'rf-register-on', false );
	assert.equal( e.localStorage.getItem( REGISTER_KEY ), null );
} );

test( 'removing one receipt and the whole list ask first', { skip }, () => {
	const w = openGenerator( { local: saved( [ row( { number: '1' } ), row( { number: '2' } ), row( { number: '3' } ) ] ) } );
	assert.equal( $( w, 'rf-register-on' ).checked, true );
	const btn = rows( w )[1].querySelector( 'button' );
	assert.equal( btn.getAttribute( 'aria-label' ), 'Remove receipt 2 from the list' );
	btn.click();
	assert.equal( shown( w, 'rf-register-ask' ), true );
	assert.equal( w.document.activeElement.id, 'rf-register-ask' );
	$( w, 'rf-register-no' ).click();
	assert.equal( register( w ).rows.length, 3 );
	btn.click();
	$( w, 'rf-register-yes' ).click();
	assert.deepEqual( register( w ).rows.map( ( r ) => r.number ), [ '1', '3' ] );
	assert.match( note( w ), /Receipt 2 was removed/ );
	assert.equal( shown( w, 'rf-register-ask' ), false );
	$( w, 'rf-register-delete' ).click();
	assert.equal( register( w ).rows.length, 2, 'nothing is deleted before the answer' );
	$( w, 'rf-register-yes' ).click();
	assert.equal( w.localStorage.getItem( REGISTER_KEY ), null );
	assert.equal( $( w, 'rf-register-on' ).checked, false );
	assert.equal( shown( w, 'rf-register-panel' ), false );
	assert.match( note( w ), /was deleted/ );
} );

test( 'two tabs share the list, and one deleted in a tab stays deleted', { skip }, async () => {
	const [ a, b ] = openTabs( [ '', 'cash-receipt' ] );
	check( a, 'rf-register-on', true );
	assert.equal( $( b, 'rf-register-on' ).checked, true );
	await download( a, 'rf-download-png' );
	await download( b, 'rf-download-png' );
	assert.deepEqual( register( a ).rows.map( ( r ) => r.number ), [ '1001', '1002' ] );
	assert.equal( rows( a ).length, 2 );
	b.asleep = true; // misses the event
	$( a, 'rf-register-delete' ).click();
	$( a, 'rf-register-yes' ).click();
	type( b, 'rf-client-name', 'Omar' );
	await download( b, 'rf-download-png' );
	assert.equal( b.localStorage.getItem( REGISTER_KEY ), null );
	assert.equal( a.localStorage.getItem( REGISTER_KEY ), null );
} );

test( 'the box is not part of the receipt: ticking it keeps the number', { skip }, async () => {
	const w = shop();
	await download( w, 'rf-download-png' );
	check( w, 'rf-register-on', true );
	assert.equal( number( w ), '1001' );
	await download( w, 'rf-download-png' );
	assert.deepEqual( register( w ).rows.map( ( r ) => r.number ), [ '1001' ] );
	await tick();
	assert.doesNotMatch( Object.values( w.sessionStorage ).join( '' ), /rf-register/ );
} );

test( '"Forget saved details" leaves the list alone', { skip }, () => {
	const w = openGenerator( { local: Object.assign( { [ PROFILE_KEY ]: '{"v":1,"name":"Shop"}' }, saved( [ row() ] ) ) } );
	$( w, 'rf-forget' ).click();
	assert.equal( w.localStorage.getItem( PROFILE_KEY ), null );
	assert.equal( register( w ).rows.length, 1 );
} );

test( 'an embed has no list and never touches it', { skip }, async () => {
	const list = saved( [ row() ] );
	const w = shop( { slug: 'cash-receipt', embed: true, local: list } );
	assert.equal( $( w, 'rf-register' ), null );
	await download( w, 'rf-download-png' );
	assert.equal( w.localStorage.getItem( REGISTER_KEY ), list[ REGISTER_KEY ] );
} );

test( 'names are shown as text, and a damaged list does not break the page', { skip }, async () => {
	const w = openGenerator( { local: saved( [ row( { client: '<img src=x onerror=alert(1)>', number: '<b>9</b>' } ) ] ) } );
	assert.equal( $( w, 'rf-register-list' ).querySelector( 'img, b' ), null );
	assert.match( rows( w )[0].textContent, /<img src=x/ );
	for ( const bad of [ '{', '[]', '{"v":2,"rows":[]}', '{"v":1,"on":true,"rows":[null,5,{"number":7,"total":"x"}]}' ] ) {
		const b = shop( { local: { [ REGISTER_KEY ]: bad } } );
		check( b, 'rf-register-on', true );
		await download( b, 'rf-download-png' );
		assert.equal( register( b ).rows.pop().number, '1001', bad );
	}
} );

test( 'a full browser storage or list says so, and the download still works', { skip }, async () => {
	const w = shop();
	check( w, 'rf-register-on', true );
	const { setItem } = w.Storage.prototype;
	w.Storage.prototype.setItem = function ( k, v ) {
		if ( k === REGISTER_KEY ) {
			throw new Error( 'QuotaExceededError' );
		}
		setItem.call( this, k, v );
	};
	assert.equal( await download( w, 'rf-download-png' ), 'receipt-1001.png' );
	assert.equal( w.alerts.length, 0 );
	assert.match( note( w ), /storage is full/ );
	check( w, 'rf-register-on', false );

	const p = openGenerator( { before( win ) {
		win.Storage.prototype.setItem = () => {
			throw new Error( 'private mode' );
		};
	} } );
	check( p, 'rf-register-on', true );
	assert.equal( $( p, 'rf-register-on' ).checked, false );
	assert.match( note( p ), /doesn't allow saving/ );

	const many = Array.from( { length: 5000 }, ( _, i ) => row( { number: 'A' + i } ) );
	const f = shop( { local: saved( many ) } );
	await download( f, 'rf-download-png' );
	assert.equal( register( f ).rows.length, 5000 );
	assert.match( note( f ), /list is full/ );
} );

test( 'a long list shows 20 at a time; the CSV has them all, oldest first', { skip }, () => {
	const w = openGenerator( { local: saved( Array.from( { length: 45 }, ( _, i ) => row( { number: 'N' + ( i + 1 ) } ) ) ) } );
	assert.equal( rows( w ).length, 20 );
	assert.match( rows( w )[0].textContent, /^N45 / );
	$( w, 'rf-register-more' ).click();
	assert.equal( rows( w ).length, 40 );
	assert.equal( w.document.activeElement, rows( w )[20].querySelector( 'button' ) );
	$( w, 'rf-register-more' ).click();
	assert.equal( rows( w ).length, 45 );
	assert.equal( shown( w, 'rf-register-more' ), false );
	const lines = csv( w ).trim().split( '\r\n' );
	assert.equal( lines.length, 46 );
	assert.match( lines[1], /^N1,/ );
} );

test( 'CSV: quotes, commas, line breaks, other scripts and formulas', () => {
	const { registerCsv } = require( path.join( JS, 'receipt-generator.js' ) );
	const line = ( over ) => registerCsv( [ row( over ) ] ).split( '\r\n' ).slice( 1 ).join( '\r\n' );
	assert.match( line( { client: 'Khan, "Ali"' } ), /,"Khan, ""Ali""",/ );
	assert.match( line( { client: 'a\nb' } ), /,"a\nb",/ );
	assert.match( line( { client: 'علی' } ), /,علی,/ );
	for ( const bad of [ '=1+1', '+1', '-1', '@SUM(A1)', ' =1+1', '\t=1' ] ) {
		assert.ok( line( { client: bad } ).includes( "'" + bad ), JSON.stringify( bad ) );
	}
	assert.match( line( { client: '=HYPERLINK("http://x","y")' } ), /,"'=HYPERLINK\(""http:\/\/x"",""y""\)",/ );
	assert.match( line( { number: 'INV-7' } ), /^INV-7,/ );
} );
