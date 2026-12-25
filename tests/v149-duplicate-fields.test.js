// Theme 1.4.9 (verified audit of 25 Dec 2026, batch D, M2): the seller's
// address and tax number have one visible field and print once. DOM tests
// with jsdom like tests/v148-form-logic.test.js; without it they are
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
const rg = require( path.join( JS, 'receipt-generator.js' ) );
const vr = require( path.join( JS, 'verify-receipt.js' ) );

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
const tick = ( ms = 450 ) => new Promise( ( r ) => setTimeout( r, ms ) ); // saveFormSoon waits 400 ms

const hintText = ( w, id ) => {
	const el = $( w, id );
	return el && ! el.hidden ? el.textContent : '';
};
const payload = ( w ) => vr.decodePayload( w.qrTexts[ w.qrTexts.length - 1 ] );
const checkRow = ( w, re ) => Array.from( w.document.querySelectorAll( '#rf-checker-result li' ) ).find( ( li ) => re.test( li.textContent ) );
// The QR code is redrawn at most every 300 ms; a clock that jumps a second
// at each look draws it on every change.
function noQrWait( w ) {
	let now = 0;
	w.Date.now = () => ( now += 1000 );
}

const PROFILE_KEY = 'rgp-business-profile';
const profile = ( extra ) => ( { [ PROFILE_KEY ]: JSON.stringify( Object.assign( { v: 1, name: 'Ali Traders', address: '12 Mall Road\nLeeds', contact: '', taxIdLabel: 'Tax ID', taxId: '11-1111111', logo: null, currency: 'USD' }, extra ) ) } );
const saved = ( w ) => JSON.parse( w.localStorage.getItem( PROFILE_KEY ) );
const count = ( str, part ) => str.split( part ).length - 1;
const shown = ( w, id ) => ! $( w, id + '-field' ).hidden;
const pick = ( w, slug ) => w.document.querySelector( '.rf-type-option[data-type="' + slug + '"]' ).dispatchEvent( new w.MouseEvent( 'click', { bubbles: true, cancelable: true } ) );
const ADDRESS = {
	'hotel-receipt': 'rf-x-hotel_address',
	'restaurant-receipt': 'rf-x-restaurant_address',
	'hardware-store-receipt': 'rf-x-store_address',
	'payment-receipt': 'rf-x-business_address',
	'childcare-receipt': 'rf-x-provider_address',
	'hra-rent-receipt': 'rf-x-landlord_address'
};
const TAX = { 'freelance-receipt': 'rf-x-tax_id', 'donation-receipt': 'rf-x-ein', 'childcare-receipt': 'rf-x-provider_tax_id' };

Object.keys( ADDRESS ).forEach( ( slug ) => {
	test( 'M2: ' + slug + ' has one address, from saved details or typed, in the preview, the QR code and the download', { skip }, async () => {
		const w = openGenerator( { slug, qr: true, local: profile( { taxId: '' } ), before: noQrWait } );
		const id = ADDRESS[ slug ];
		assert.equal( shown( w, 'rf-business-address' ), false );
		assert.match( $( w, 'rf-same-as-note' ).textContent, /^On this receipt, enter your address in "/ );
		assert.equal( $( w, id ).value, '12 Mall Road, Leeds' );
		assert.equal( count( text( w ), '12 Mall Road' ), 1 );
		item( w, 0, 'Thing', '1', '10' );
		await tick();
		assert.equal( saved( w ).address, '12 Mall Road\nLeeds', 'line breaks stay until the address is edited' );
		type( w, id, '9 New Lane' );
		assert.equal( count( text( w ), '9 New Lane' ), 1 );
		assert.doesNotMatch( text( w ), /12 Mall Road/ );
		assert.deepEqual( payload( w ).x.filter( ( e ) => /New Lane|Mall/.test( e[1] ) ).length, 1 );
		await tick();
		assert.equal( saved( w ).address, '9 New Lane' );
		await download( w, 'rf-download-png' );
		assert.equal( count( w.drawn[0], '9 New Lane' ), 1 );
	} );
} );

Object.keys( TAX ).forEach( ( slug ) => {
	test( 'M2: ' + slug + ' has one tax number, never in the QR code', { skip }, async () => {
		const w = openGenerator( { slug, qr: true, local: profile(), before: noQrWait } );
		assert.equal( shown( w, 'rf-tax-id' ), false );
		assert.equal( $( w, TAX[ slug ] ).value, '11-1111111' );
		assert.equal( count( text( w ), '11-1111111' ), 1 );
		type( w, TAX[ slug ], '22-2222222' );
		assert.equal( count( text( w ), '22-2222222' ), 1 );
		assert.doesNotMatch( text( w ), /11-1111111/ );
		assert.doesNotMatch( JSON.stringify( payload( w ) ), /1111111|2222222/ );
		type( w, 'rf-business-name', 'Ali Traders' );
		item( w, 0, 'Thing', '1', '10' );
		await download( w, 'rf-download-pdf' );
		assert.equal( count( w.drawn[0], '22-2222222' ), 1 );
		await tick();
		const own = slug === 'childcare-receipt';
		assert.equal( saved( w ).taxId, own ? '11-1111111' : '22-2222222' );
		assert.equal( /not saved with your business details/.test( hintText( w, 'rf-not-saved-hint' ) ), own );
	} );
} );

test( 'M2: a childcare number (maybe an SSN) never reaches the saved details or another type', { skip }, async () => {
	const w = openGenerator( { local: profile( { taxId: '' } ) } );
	pick( w, 'childcare-receipt' );
	type( w, 'rf-x-provider_tax_id', '123-45-6789' );
	await tick();
	assert.doesNotMatch( w.localStorage.getItem( PROFILE_KEY ), /6789/ );
	pick( w, 'general' );
	assert.doesNotMatch( text( w ), /6789/ );
	assert.equal( $( w, 'rf-tax-id' ).value, '' );
} );

test( 'M2: a freelance number prints with its chosen type', { skip }, () => {
	const w = openGenerator( { slug: 'freelance-receipt' } );
	assert.equal( shown( w, 'rf-tax-id-label' ), true );
	assert.equal( shown( w, 'rf-business-address' ), true );
	type( w, 'rf-x-tax_id', '29ABCDE1234F1Z5' );
	assert.match( text( w ), /Your Tax ID: 29ABCDE/ );
	select( w, 'rf-tax-id-label', 'GSTIN' );
	assert.match( text( w ), /GSTIN: 29ABCDE/ );
	assert.equal( count( text( w ), '29ABCDE' ), 1 );
} );

test( 'M2: a saved VAT number is not an EIN, so a donation receipt keeps it apart', { skip }, async () => {
	const w = openGenerator( { slug: 'donation-receipt', local: profile( { taxIdLabel: 'VAT No.', taxId: 'GB1' } ) } );
	assert.equal( shown( w, 'rf-tax-id' ), true );
	assert.equal( shown( w, 'rf-tax-id-label' ), true );
	assert.equal( $( w, 'rf-x-ein' ).value, '' );
	assert.match( text( w ), /VAT No\.: GB1/ );
	type( w, 'rf-x-ein', '12-3456789' );
	assert.match( text( w ), /EIN \/ Charity Registration No\.: 12-3456789/ );
	await tick();
	assert.equal( saved( w ).taxId, 'GB1' );
	// Calling it an EIN makes it a second EIN: only the template's prints.
	select( w, 'rf-tax-id-label', 'EIN' );
	assert.equal( shown( w, 'rf-tax-id' ), false );
	assert.doesNotMatch( text( w ), /GB1/ );
} );

test( 'M2: the homepage picker carries the address and number between types', { skip }, () => {
	const w = openGenerator();
	type( w, 'rf-business-address', '1 High St' );
	type( w, 'rf-tax-id', '12-3456789' );
	pick( w, 'hotel-receipt' );
	assert.equal( $( w, 'rf-x-hotel_address' ).value, '1 High St' );
	assert.match( text( w ), /Tax ID: 12-3456789/ );
	type( w, 'rf-x-hotel_address', '2 Low St' );
	pick( w, 'restaurant-receipt' );
	assert.equal( $( w, 'rf-x-restaurant_address' ).value, '2 Low St' );
	pick( w, 'donation-receipt' );
	assert.equal( $( w, 'rf-x-ein' ).value, '12-3456789' );
	assert.equal( shown( w, 'rf-business-address' ), true );
	assert.equal( count( text( w ), '2 Low St' ), 1 );
	pick( w, 'general' );
	assert.equal( $( w, 'rf-business-address' ).value, '2 Low St' );
	assert.equal( shown( w, 'rf-tax-id' ), true );
	assert.equal( $( w, 'rf-same-as-note' ).hidden, true );
	assert.match( text( w ), /2 Low St/ );
} );

test( 'M2: drafts, old and new', { skip }, async () => {
	const key = 'rgp-form:/hotel-receipt/';
	const open = ( fields ) => openGenerator( { slug: 'hotel-receipt', session: { [ key ]: JSON.stringify( { type: 'general', fields, items: [], logo: null } ) } } );
	// From before 1.4.9: only the common field, or both.
	assert.equal( $( open( { 'rf-business-address': 'A Road\nTown' } ), 'rf-x-hotel_address' ).value, 'A Road, Town' );
	const both = open( { 'rf-business-address': 'A Road', 'rf-x-hotel_address': 'B Road' } );
	assert.match( text( both ), /B Road/ );
	assert.doesNotMatch( text( both ), /A Road/ );

	// A number cleared on the childcare form stays cleared after a reload.
	const w = openGenerator( { slug: 'childcare-receipt', local: profile() } );
	type( w, 'rf-x-provider_tax_id', '' );
	await tick();
	const again = openGenerator( { slug: 'childcare-receipt', local: profile(), session: { 'rgp-form:/childcare-receipt/': w.sessionStorage.getItem( 'rgp-form:/childcare-receipt/' ) } } );
	assert.equal( $( again, 'rf-x-provider_tax_id' ).value, '' );
	assert.doesNotMatch( text( again ), /1111111/ );
} );

test( 'M2: property, service, project and trip addresses stay separate', { skip }, () => {
	[ [ 'rent-receipt', 'property' ], [ 'hra-rent-receipt', 'property' ], [ 'cleaning-receipt', 'service_address' ], [ 'construction-receipt', 'project_address' ], [ 'taxi-receipt', 'pickup' ] ].forEach( ( [ slug, id ] ) => {
		const w = openGenerator( { slug, local: profile() } );
		assert.equal( $( w, 'rf-x-' + id ).value, '', slug );
		type( w, 'rf-x-' + id, 'Site 7' );
		assert.match( text( w ), /Site 7/ );
		assert.match( text( w ), /12 Mall Road/ );
	} );
} );

test( 'M2: the checker ticks the address and number of the template field', { skip }, () => {
	const w = openGenerator( { slug: 'childcare-receipt', local: profile() } );
	assert.match( checkRow( w, /Care provider address/ ).className, /ok/ );
	assert.match( checkRow( w, /Provider taxpayer ID/ ).className, /ok/ );
	type( w, 'rf-x-provider_address', '' );
	assert.doesNotMatch( checkRow( w, /Care provider address/ ).className, /ok/ );
	const hotel = openGenerator( { slug: 'hotel-receipt', local: profile() } );
	assert.match( checkRow( hotel, /Place of the expense/ ).className, /ok/ );
} );

test( 'M2: the script hides the same fields the page is served with', { skip }, () => {
	[ '', ...Object.keys( ADDRESS ), ...Object.keys( TAX ), 'rent-receipt', 'cash-receipt' ].forEach( ( slug ) => {
		const page = new JSDOM( render( slug ).html ).window.document;
		const w = openGenerator( { slug } );
		[ 'rf-business-address-field', 'rf-tax-id-field', 'rf-tax-id-label-field' ].forEach( ( id ) => {
			assert.equal( $( w, id ).hidden, page.getElementById( id ).hidden, slug + ' ' + id );
		} );
	} );
} );
