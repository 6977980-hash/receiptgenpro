<?php
/**
 * Theme 1.4.9 (verified audit of 25 Dec 2026, batch D, M2): the template
 * fields that replace a "Business details" field. The form behaviour is in
 * tests/v149-duplicate-fields.test.js.
 * Runs without WordPress. Run: php tests/php/v149-test.php
 */

define( 'ABSPATH', __DIR__ . '/' );

function date_i18n( $format ) {
	return gmdate( $format );
}
function home_url( $path = '' ) {
	return 'https://example.com' . $path;
}

function wp_parse_args( $args, $defaults = array() ) {
	return array_merge( $defaults, (array) $args );
}

$theme = dirname( __DIR__, 2 ) . '/wp-content/themes/receiptgenpro';
require $theme . '/inc/category-data.php';
require $theme . '/inc/requirements.php';

$failures = 0;
function check( $ok, $message ) {
	global $failures;
	if ( ! $ok ) {
		$failures++;
		echo "FAIL: $message\n";
	}
}

$found = array();
foreach ( rf_receipt_categories() as $slug => $cat ) {
	foreach ( $cat['form']['extra'] ?? array() as $f ) {
		if ( isset( $f['same_as'] ) ) {
			$found[ $slug . ':' . $f['id'] ] = $f['same_as'];
			check( 'text' === $f['type'], $f['id'] . ' is a text field' );
		} else {
			// A new seller address or tax number field needs a same_as. The
			// other addresses are of a property, a service or a project.
			$other = in_array( $f['id'], array( 'service_address', 'project_address' ), true );
			check( $other || ! preg_match( '/_address$|tax_id|^ein$/', $f['id'] ), "$slug: {$f['id']} has a same_as" );
		}
	}
}
ksort( $found );
check(
	array(
		'childcare-receipt:provider_address'     => 'address',
		'childcare-receipt:provider_tax_id'      => 'private_tax_id',
		'donation-receipt:ein'                   => 'ein',
		'freelance-receipt:tax_id'               => 'tax_id',
		'hardware-store-receipt:store_address'   => 'address',
		'hotel-receipt:hotel_address'            => 'address',
		'hra-rent-receipt:landlord_address'      => 'address',
		'payment-receipt:business_address'       => 'address',
		'restaurant-receipt:restaurant_address'  => 'address',
	) === $found,
	'the fields with a same_as: ' . json_encode( $found )
);

if ( $failures ) {
	echo "$failures check(s) failed.\n";
	exit( 1 );
}
echo "v149 checks passed\n";
