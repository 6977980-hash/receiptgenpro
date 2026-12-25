// Theme 1.4.8 (verified audit of 25 Dec 2026, batch C): the yearly PAN limit
// (H4), the hotel balance (M4), what a donor got in return (M6), reversed
// dates (N3), a credit note's method (N5) and a bad currency code (N6). DOM
// tests with jsdom like tests/v147-two-tabs.test.js; without it they are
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
const notice = ( w ) => hintText( w, 'rf-form-notice' );
const payload = ( w ) => vr.decodePayload( w.qrTexts[ w.qrTexts.length - 1 ] );
const checkRow = ( w, re ) => Array.from( w.document.querySelectorAll( '#rf-checker-result li' ) ).find( ( li ) => re.test( li.textContent ) );
const statementBox = ( w ) => $( w, 'rf-statement' );
const NO_GOODS = 'No goods or services were provided';
// The QR code is redrawn at most every 300 ms; a clock that jumps a second
// at each look draws it on every change.
function noQrWait( w ) {
	let now = 0;
	w.Date.now = () => ( now += 1000 );
}
// The homepage form switched to a receipt type.
function pick( w, slug ) {
	w.document.querySelector( '.rf-type-option[data-type="' + slug + '"]' ).dispatchEvent( new w.MouseEvent( 'click', { bubbles: true, cancelable: true } ) );
}

// ---- H4 ----------------------------------------------------------------------

test( 'H4: the PAN check compares a year of the rent with 1,00,000', () => {
	const checks = [ { label: 'PAN', field: 'x:landlord_pan', when: { total_over: 100000, per_year: true } } ];
	const status = ( amount, months = 1, currency = 'INR' ) => rg.evaluateChecks( checks, { x: { landlord_pan: false }, amount, months, currency }, 'INR' )[0].status;
	assert.equal( status( 8333 ), 'na' );
	assert.equal( status( 8333.01 ), 'na', '99,996.12 a year' );
	assert.equal( status( 8333.33 ), 'na', '99,999.96 a year' );
	assert.equal( status( 8333.34 ), 'missing', '1,00,000.08 a year' );
	assert.equal( status( 8334 ), 'missing' );
	assert.equal( status( 25000, 3 ), 'na', 'exactly 1,00,000 a year' );
	assert.equal( status( 100000, 12 ), 'na' );
	assert.equal( status( 100000.01, 12 ), 'missing' );
	assert.equal( status( 9000, 1, 'USD' ), 'currency' );
} );

test( 'H4: busiestYear adds up the months of one Indian tax year', () => {
	const months = ( from, to ) => rg.monthRange( from, to ).months;
	assert.deepEqual( rg.busiestYear( months( '2026-04', '2027-03' ), 8333.34 ), { count: 12, amount: 100000.08 } );
	assert.deepEqual( rg.busiestYear( months( '2026-04', '2026-09' ), 12000 ), { count: 6, amount: 72000 } );
	assert.deepEqual( rg.busiestYear( months( '2026-10', '2027-09' ), 9000 ), { count: 6, amount: 54000 } );
	assert.deepEqual( rg.busiestYear( [], 9000 ), { count: 0, amount: 0 } );
} );

test( 'H4: the checker and the several-months panel agree', { skip }, () => {
	const w = openGenerator( { slug: 'hra-rent-receipt' } );
	type( w, 'rf-months-from', '2026-04' );
	type( w, 'rf-months-to', '2027-03' );
	[ [ '8333', false ], [ '8333.01', false ], [ '8333.33', false ], [ '8333.34', true ], [ '8334', true ] ].forEach( ( [ rent, needed ] ) => {
		item( w, 0, 'House rent', '1', rent );
		const row = checkRow( w, /Landlord PAN/ );
		assert.match( row.textContent, needed ? /Needed if you pay this rent for the whole year/ : /Not needed if you pay this rent for the whole year/, rent );
		assert.equal( hintText( w, 'rf-months-note' ) !== '', needed, rent );
	} );
	assert.equal( hintText( w, 'rf-months-note' ).slice( 0, 71 ), 'The 12 months chosen come to ₹1,00,008.00, above ₹1,00,000, so the land' );

	// Six months at 12,000 is 72,000: a question, not "is needed on the receipts".
	item( w, 0, 'House rent', '1', '12000' );
	type( w, 'rf-months-to', '2026-09' );
	assert.match( hintText( w, 'rf-months-note' ), /^The 6 months chosen come to ₹72,000\.00\. Did you pay other rent in the same tax year/ );
	type( w, 'rf-months-from', '2026-09' );
	assert.match( hintText( w, 'rf-months-note' ), /^The month chosen comes to ₹12,000\.00\./ );
	// October to September is two tax years, six months in each.
	type( w, 'rf-months-from', '2026-10' );
	type( w, 'rf-months-to', '2027-09' );
	assert.match( hintText( w, 'rf-months-note' ), /^The 6 months in one tax year \(April to March\) come to ₹72,000\.00\./ );
	// With the PAN, or in another currency, there is nothing to say.
	type( w, 'rf-x-landlord_pan', 'ABCDE1234F' );
	assert.equal( hintText( w, 'rf-months-note' ), '' );
	assert.ok( checkRow( w, /Landlord PAN/ ).classList.contains( 'rf-check-ok' ) );
	type( w, 'rf-x-landlord_pan', '' );
	select( w, 'rf-currency', 'USD' );
	assert.equal( hintText( w, 'rf-months-note' ), '' );
	assert.match( checkRow( w, /Landlord PAN/ ).textContent, /limit is in INR/ );
} );

// ---- M4 ----------------------------------------------------------------------

function hotelBalance( w ) {
	item( w, 0, 'Room', '3', '100' );
	const totals = () => $( w, 'rf-receipt-preview' ).querySelector( '.rf-receipt-totals' ).textContent;
	assert.ok( ! /Amount Paid|Balance/.test( totals() ), 'blank: paid in full, no balance line' );
	[ [ '0', 'Amount Paid$0.00Balance Due$300.00' ], [ '120', 'Amount Paid$120.00Balance Due$180.00' ], [ '300', 'Amount Paid$300.00Balance Due$0.00' ], [ '350', 'Amount Paid$350.00Change / Credit$50.00' ] ].forEach( ( [ paid, want ] ) => {
		type( w, 'rf-amount-paid', paid );
		assert.ok( totals().endsWith( 'Total$300.00' + want ), paid + ': ' + totals() );
		assert.equal( payload( w ).pd, Number( paid ) * 100 );
	} );
}

test( 'M4: the hotel folio has Amount Paid and prints the balance', { skip }, async () => {
	const w = openGenerator( { slug: 'hotel-receipt', qr: true, before: noQrWait } );
	hotelBalance( w );
} );

test( 'M4: also from the homepage picker', { skip }, () => {
	const w = openGenerator( { qr: true, before: noQrWait } );
	assert.equal( $( w, 'rf-amount-paid' ), null );
	pick( w, 'hotel-receipt' );
	hotelBalance( w );
} );

// ---- M6 ----------------------------------------------------------------------

[ 'single', 'annual' ].forEach( ( mode ) => {
	test( 'M6: a benefit of 0 is no benefit (' + mode + ')', { skip }, () => {
		const w = openGenerator( { slug: 'donation-receipt', qr: true, before: noQrWait } );
		select( w, 'rf-doc-mode', mode );
		item( w, 0, 'Cash donation', '1', '100' );
		[ '0', '-5', '0.00' ].forEach( ( v ) => {
			type( w, 'rf-x-qpq_value', v );
			assert.ok( text( w ).includes( NO_GOODS ), v );
			assert.ok( ! text( w ).includes( 'the donor received' ), v );
			assert.equal( statementBox( w ).checked, true );
			assert.equal( statementBox( w ).disabled, false );
			assert.ok( ! payload( w ).x.some( ( e ) => /value/.test( e[0] ) ), v + ' is not in the QR code' );
		} );
		type( w, 'rf-x-qpq_value', '-5' );
		assert.equal( notice( w ), 'Negative numbers count as 0.' );
		// A description with a value of 0: something was given, no "$0.00".
		type( w, 'rf-x-qpq_value', '0' );
		type( w, 'rf-x-qpq_desc', 'Gala dinner ticket' );
		assert.match( text( w ), /the donor received Gala dinner ticket\. Only the amount above their value/ );
		assert.ok( ! text( w ).includes( NO_GOODS ) );
		type( w, 'rf-x-qpq_value', '60' );
		assert.match( text( w ), /estimated value of \$60\.00\. Only the amount above this value/ );
		assert.ok( payload( w ).x.some( ( e ) => e[1] === '60' ) );
	} );
} );

test( 'M6: the "no goods or services" box follows the benefit and gets its state back', { skip }, async () => {
	const w = openGenerator( { slug: 'donation-receipt' } );
	const box = statementBox( w );
	item( w, 0, 'Cash donation', '1', '100' );
	type( w, 'rf-x-qpq_value', '60' );
	assert.equal( box.checked, false );
	assert.equal( box.disabled, true );
	assert.match( hintText( w, 'rf-statement-hint' ), /received in return/ );
	assert.equal( box.getAttribute( 'aria-describedby' ), 'rf-statement-hint' );
	assert.ok( checkRow( w, /goods or services were given in return/ ).classList.contains( 'rf-check-ok' ) );

	// A reload with the benefit: still off, and the tick comes back after it.
	await tick();
	const key = 'rgp-form:/donation-receipt/';
	const draft = w.sessionStorage.getItem( key );
	assert.equal( JSON.parse( draft ).fields[ 'rf-statement' ], true, 'the visitor\'s own choice is saved' );
	const again = openGenerator( { slug: 'donation-receipt', session: { [ key ]: draft } } );
	assert.equal( statementBox( again ).checked, false );
	assert.equal( statementBox( again ).disabled, true );
	type( again, 'rf-x-qpq_value', '' );
	assert.equal( statementBox( again ).checked, true );
	assert.equal( statementBox( again ).disabled, false );
	assert.ok( text( again ).includes( NO_GOODS ) );

	// A box the visitor unticked stays unticked.
	type( w, 'rf-x-qpq_value', '' );
	check( w, 'rf-statement', false );
	type( w, 'rf-x-qpq_value', '60' );
	type( w, 'rf-x-qpq_value', '' );
	assert.equal( box.checked, false );
	assert.equal( hintText( w, 'rf-statement-hint' ), '' );
	assert.equal( box.hasAttribute( 'aria-describedby' ), false );
} );

test( 'M6: a benefit worth the whole gift or more gets a note', { skip }, () => {
	[ 'single', 'annual' ].forEach( ( mode ) => {
		const w = openGenerator( { slug: 'donation-receipt' } );
		select( w, 'rf-doc-mode', mode );
		item( w, 0, 'Cash donation', '1', '50' );
		type( w, 'rf-x-qpq_value', '49.99' );
		assert.equal( hintText( w, 'rf-qpq-hint' ), '' );
		[ '50', '60' ].forEach( ( v ) => {
			type( w, 'rf-x-qpq_value', v );
			assert.match( hintText( w, 'rf-qpq-hint' ), /as much as the gift or more/, mode + ' ' + v );
		} );
		// With an in-kind gift the total isn't the whole gift.
		item( w, 1, 'In-kind: 3 boxes of food', '1', '' );
		assert.equal( hintText( w, 'rf-qpq-hint' ), '' );
	} );
} );

test( 'M6: an in-kind gift has no payment method, and a price gets a note', { skip }, () => {
	const w = openGenerator( { slug: 'donation-receipt', qr: true, before: noQrWait } );
	item( w, 0, '3 boxes of canned food', '1', '40' );
	assert.match( text( w ), /Payment Method: Online Payment/ );
	assert.equal( notice( w ), '' );
	select( w, 'rf-x-gift_type', 'In-kind (non-cash)' );
	assert.match( notice( w ), /Gift Type is in-kind, but a price is entered/ );
	assert.ok( ! text( w ).includes( 'Payment Method' ) );
	assert.equal( payload( w ).pm, '' );
	assert.equal( $( w, 'rf-payment-method-field' ).hidden, true );
	assert.ok( text( w ).includes( '$40.00' ), 'the price is still printed' );
	item( w, 0, '3 boxes of canned food', '1', '' );
	assert.equal( notice( w ), '' );
	assert.ok( text( w ).includes( 'No value stated' ) );
	select( w, 'rf-x-gift_type', 'Cash / cheque / card' );
	assert.equal( $( w, 'rf-payment-method-field' ).hidden, false );
	assert.match( text( w ), /Payment Method: Online Payment/ );
	assert.equal( payload( w ).pm, 'Online Payment' );
} );

test( 'M6: a statement notes gifts dated outside its tax year', { skip }, () => {
	const w = openGenerator( { slug: 'donation-receipt' } );
	select( w, 'rf-doc-mode', 'annual' );
	type( w, 'rf-tax-year', '2026' );
	const giftDate = ( n, v ) => {
		const el = w.document.querySelectorAll( '.rf-item-date' )[ n ];
		el.value = v;
		el.dispatchEvent( new w.Event( 'input', { bubbles: true } ) );
	};
	item( w, 0, 'Cash donation', '1', '100' );
	item( w, 1, 'Cash donation', '1', '50' );
	assert.equal( notice( w ), '', 'no dates yet' );
	giftDate( 0, '2026-12-31' );
	giftDate( 1, '2027-01-01' );
	assert.match( notice( w ), /^1 gift is dated outside 2026, the tax year of this statement/ );
	giftDate( 0, '2025-12-31' );
	assert.match( notice( w ), /^2 gifts are dated outside 2026/ );
	giftDate( 0, '2026-01-01' );
	giftDate( 1, '2026-06-01' );
	assert.equal( notice( w ), '' );
	giftDate( 1, '2027-01-01' );
	select( w, 'rf-doc-mode', 'single' );
	assert.equal( notice( w ), '', 'only on a statement' );
} );

// ---- N3 ----------------------------------------------------------------------

test( 'N3: isReversed', () => {
	assert.equal( rg.isReversed( '2026-06-30', '2026-06-01' ), true );
	assert.equal( rg.isReversed( '2026-06-01', '2026-06-01' ), false );
	assert.equal( rg.isReversed( '2026-06-01', '2026-06-30' ), false );
	assert.equal( rg.isReversed( '', '2026-06-30' ), false );
	assert.equal( rg.isReversed( '2026-06-30', '' ), false );
} );

[ [ 'hotel-receipt', 'checkin', 'checkout', /Check-out is before check-in/ ], [ 'rent-receipt', 'period_from', 'period_to', /rent period ends before it starts/, /Rent period/ ], [ 'childcare-receipt', 'care_from', 'care_to', /care period ends before it starts/, /Dates the care/ ] ].forEach( ( [ slug, from, to, message, row ] ) => {
	test( 'N3: reversed dates on /' + slug + '/ get a note and do not block', { skip }, async () => {
		const w = openGenerator( { slug } );
		const hint = 'rf-' + to + '-hint';
		type( w, 'rf-business-name', 'Test Co' );
		item( w, 0, 'Item', '1', '100' );
		type( w, 'rf-x-' + from, '2026-06-30' );
		assert.equal( hintText( w, hint ), '', 'one date' );
		type( w, 'rf-x-' + to, '2026-06-01' );
		assert.match( hintText( w, hint ), message );
		assert.equal( $( w, 'rf-x-' + to ).getAttribute( 'aria-describedby' ), hint );
		if ( row ) {
			assert.ok( checkRow( w, row ).classList.contains( 'rf-check-missing' ) );
			assert.match( checkRow( w, row ).textContent, /wrong order/ );
		}
		await download( w, 'rf-download-png' );
		type( w, 'rf-x-' + to, '2026-06-30' );
		assert.equal( hintText( w, hint ), '', 'the same day is fine' );
		if ( row ) {
			assert.ok( checkRow( w, row ).classList.contains( 'rf-check-ok' ) );
		}
	} );
} );

// ---- N5 ----------------------------------------------------------------------

test( 'N5: a credit note has a credit method, and switching back restores the refund method', { skip }, async () => {
	const w = openGenerator( { slug: 'refund-receipt', qr: true, before: noQrWait } );
	const label = () => w.document.querySelector( 'label[for="rf-x-refund_method"]' ).textContent;
	item( w, 0, 'Headphones', '1', '100' );
	assert.match( text( w ), /Refund Method: Original payment card/ );
	select( w, 'rf-x-refund_method', 'Bank transfer' );
	select( w, 'rf-doc-mode', 'credit' );
	assert.equal( label(), 'Credit Method' );
	assert.match( text( w ), /Credit Method: Store credit/ );
	assert.ok( ! text( w ).includes( 'Refund Method' ) );
	assert.ok( payload( w ).x.some( ( e ) => e[0] === 'Credit Method' && e[1] === 'Store credit' ) );
	select( w, 'rf-doc-mode', 'refund' );
	assert.equal( label(), 'Refund Method' );
	assert.match( text( w ), /Refund Method: Bank transfer/ );

	// A method picked for the credit note is kept, also over a reload.
	select( w, 'rf-doc-mode', 'credit' );
	select( w, 'rf-x-refund_method', 'Cash' );
	await tick();
	const key = 'rgp-form:/refund-receipt/';
	const again = openGenerator( { slug: 'refund-receipt', session: { [ key ]: w.sessionStorage.getItem( key ) } } );
	assert.match( text( again ), /Credit Method: Cash/ );
	select( again, 'rf-doc-mode', 'refund' );
	assert.match( text( again ), /Refund Method: Original payment card/ );
} );

test( 'N5: on the homepage, choosing the type again starts a refund with a refund method', { skip }, () => {
	const w = openGenerator();
	pick( w, 'refund-receipt' );
	select( w, 'rf-doc-mode', 'credit' );
	assert.match( text( w ), /Credit Method: Store credit/ );
	pick( w, 'refund-receipt' );
	assert.match( text( w ), /Refund Method: Original payment card/ );
	select( w, 'rf-doc-mode', 'credit' );
	assert.match( text( w ), /Credit Method: Store credit/ );
} );

// ---- N6 ----------------------------------------------------------------------

test( 'N6: a currency code that is not three letters gets a hint and a check before download', { skip }, async () => {
	const w = openGenerator();
	type( w, 'rf-business-name', 'Test Co' );
	item( w, 0, 'Item', '1', '2' );
	select( w, 'rf-currency', 'OTHER' );
	[ '', 'C', 'b1', '123' ].forEach( ( code ) => {
		type( w, 'rf-currency-code', code );
		assert.match( hintText( w, 'rf-currency-code-warn' ), /three-letter code/, code );
	} );
	assert.equal( $( w, 'rf-currency-code' ).getAttribute( 'aria-describedby' ), 'rf-currency-code-hint rf-currency-code-warn' );
	$( w, 'rf-download-png' ).click();
	assert.equal( w.files.length, 0 );
	assert.equal( $( w, 'rf-export-check-text' ).textContent, 'Before you download: the currency code is not three letters, so the amounts have no currency.' );
	$( w, 'rf-export-back' ).click();
	assert.equal( w.document.activeElement.id, 'rf-currency-code' );
	$( w, 'rf-download-png' ).click();
	type( w, 'rf-currency-code', 'chf' );
	assert.equal( $( w, 'rf-export-check' ).hidden, true, 'fixed in the form' );
	assert.equal( hintText( w, 'rf-currency-code-warn' ), '' );
	assert.equal( $( w, 'rf-currency-code' ).getAttribute( 'aria-describedby' ), 'rf-currency-code-hint' );
	assert.ok( text( w ).includes( 'CHF 2.00' ) );
	await download( w, 'rf-download-png' );

	// "Download anyway" still works.
	type( w, 'rf-currency-code', 'b1' );
	$( w, 'rf-download-png' ).click();
	$( w, 'rf-export-anyway' ).click();
	for ( let i = 0; i < 100 && w.files.length < 2; i++ ) {
		await tick( 5 );
	}
	assert.equal( w.files.length, 2 );
	select( w, 'rf-currency', 'USD' );
	assert.equal( hintText( w, 'rf-currency-code-warn' ), '' );
} );
