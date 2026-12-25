// Theme 1.4.6 (verified audit of 25 Dec 2026, batch A): the widget credit
// link (H1) and the salon tip total the page text now describes (M3).
// Run: node --test tests/
'use strict';

const test = require( 'node:test' );
const assert = require( 'node:assert/strict' );

const wb = require( '../wp-content/themes/receiptgenpro/assets/js/widget-builder.js' );
const rg = require( '../wp-content/themes/receiptgenpro/assets/js/receipt-generator.js' );

test( 'H1 the credit link is the brand with rel=nofollow, whatever the template', () => {
	[ [ 'receipt', 'Receipt Generator (general)', '' ], [ 'hra-rent-receipt', 'HRA Rent Receipt Generator', 'hra-rent-receipt/' ] ].forEach( ( t ) => {
		const code = wb.buildCode( { embedBase: 'https://receiptgenpro.com/embed/', site: 'https://receiptgenpro.com/', brand: 'ReceiptGenPro', slug: t[0], label: t[1], page: 'https://receiptgenpro.com/' + t[2], height: 1600 } );
		assert.deepEqual( code.match( /<a [\s\S]*?<\/a>/g ), [ '<a href="https://receiptgenpro.com/' + t[2] + '" rel="nofollow">ReceiptGenPro</a>' ] );
		assert.match( code, /rgpHeight/ );
	} );
} );

test( 'M3 a tip in the Tip field is added once, after tax: 29.50 + 7% + 5.00 = 36.57', () => {
	const t = rg.calcTotals( 2950, 0, 'percent', [ 7 ], 500 );
	assert.equal( t.totalCents, 3657 );
} );
