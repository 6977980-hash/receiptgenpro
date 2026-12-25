<?php
/**
 * ReceiptGenPro — sample receipts on the template pages (v1.5.0)
 *
 * One finished receipt per template, so a visitor sees the result before
 * filling in the form (verified audit of 25 Dec, batch G). The pictures
 * are assets/img/samples/<slug>.webp, made by tools/make-sample-receipts.js
 * in the repository from invented details, with SAMPLE written across them.
 * After changing a design or a template's fields, run that script again and
 * update the sizes here; tests/php/v150-test.php compares them.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * slug => array( name, width, height, what the sample shows ). Every amount
 * in the last text is checked against the generator by
 * tests/v150-batch-g.test.js.
 */
function rf_sample_receipts() {
	return array(
		'rent-receipt'           => array( 'Rent Receipt', 900, 918, 'December rent of $1,200.00 with $1,000.00 paid, so the receipt prints a balance due of $200.00 and the amount received in words.' ),
		'hotel-receipt'          => array( 'Hotel Receipt', 900, 849, 'Three nights at $100.00 plus breakfast, 10% tax added to the $330.00 subtotal, and $363.00 paid in full.' ),
		'restaurant-receipt'     => array( 'Restaurant Receipt', 570, 1160, 'Two dishes for table 7 on the Thermal Slip design. The 8% tax is worked out on the food only; the $5.00 tip is added after it, for a total of $34.70.' ),
		'cash-receipt'           => array( 'Cash Receipt', 900, 860, 'A $150.00 advance in cash on a $250.00 order, with the amount in words, the $100.00 still due and a line for the signature.' ),
		'freelance-receipt'      => array( 'Freelance Payment Receipt', 900, 703, 'A fixed $400.00 milestone and 12.5 hours at $60.00 on one receipt, with the project and the invoice reference.' ),
		'mechanic-receipt'       => array( 'Auto Repair Receipt', 900, 872, 'Parts and labor on separate lines (1.5 hours at $90.00), the vehicle, its odometer reading and the warranty, with 7% tax: $235.40 in total.' ),
		'cleaning-receipt'       => array( 'Cleaning Service Receipt', 900, 774, 'Four hours of cleaning and a carpet shampoo, with a 10% discount taken off the $200.00 subtotal: $180.00 to pay.' ),
		'donation-receipt'       => array( 'Donation Receipt', 900, 865, 'A $300.00 cash gift with the statement that no goods or services were given in return, the organization\'s EIN and its tax status.' ),
		'taxi-receipt'           => array( 'Taxi Receipt', 900, 744, 'A $32.50 fare, a $4.00 airport surcharge and a $6.00 tip, with the pickup, drop-off, time, distance and vehicle number.' ),
		'childcare-receipt'      => array( 'Childcare Receipt', 900, 857, 'Five days of care and meals for one child, $270.00 in all, with the provider\'s address and tax number and the dates of care.' ),
		'hardware-store-receipt' => array( 'Hardware Store Receipt', 570, 1067, 'Items with their SKU numbers on the Thermal Slip design for till rolls, with 7.5% sales tax: $30.59 in total.' ),
		'salon-spa-receipt'      => array( 'Salon Receipt', 900, 756, 'A service and a product with 8% tax on both, then a $12.00 tip that is not taxed: $90.84 in total.' ),
		'construction-receipt'   => array( 'Contractor Payment Receipt', 900, 944, 'A $5,000.00 progress payment for phase 2 of 4, with materials and labor listed and $2,500.00 still to pay.' ),
		'hra-rent-receipt'       => array( 'HRA Rent Receipt', 900, 824, 'One month\'s rent of ₹18,000.00 with the landlord\'s PAN and address, the rent month, and the amount in words.' ),
		'payment-receipt'        => array( 'Payment Receipt', 900, 894, 'A $600.00 part payment of an $850.00 invoice, with the bank reference, the invoice number and the $250.00 balance.' ),
		'deposit-receipt'        => array( 'Deposit Receipt', 900, 844, 'A refundable $1,200.00 security deposit, the home it is for, and when it will be paid back.' ),
		'refund-receipt'         => array( 'Refund Receipt', 900, 821, 'A returned item at $75.00 with $6.00 tax refunded, tied to the original receipt number and date: $81.00 back to the customer\'s card.' ),
		'missing-receipt-form'   => array( 'Missing Receipt Declaration', 900, 937, 'A $42.00 taxi fare with no receipt: the vendor, the date, the business purpose, why the receipt is missing, and lines for both signatures.' ),
	);
}

/** The sample's heading, picture and caption for a template page, or ''. */
function rf_sample_receipt_html( $slug ) {
	$all = rf_sample_receipts();
	if ( ! isset( $all[ $slug ] ) ) {
		return '';
	}
	list( $name, $width, $height, $shows ) = $all[ $slug ];
	$file = 'assets/img/samples/' . $slug . '.webp';
	return '<section class="rf-sample">'
		. '<h2>Sample ' . esc_html( $name ) . '</h2>'
		. '<figure><img' . ( $width < 600 ? ' class="rf-sample-slip"' : '' )
		. ' src="' . esc_url( get_template_directory_uri() . '/' . $file . '?ver=' . rf_asset_ver( $file ) ) . '"'
		. ' width="' . (int) $width . '" height="' . (int) $height . '" loading="lazy" decoding="async"'
		. ' alt="' . esc_attr( 'Sample ' . str_replace( 'hra ', 'HRA ', strtolower( $name ) ) . ' made with this generator, with the word SAMPLE across it' ) . '">'
		. '<figcaption>' . esc_html( $shows ) . ' <span class="rf-muted">Made with this generator from invented details.</span></figcaption></figure>'
		. '</section>';
}
