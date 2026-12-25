<?php
/**
 * Theme 1.4.8 (verified audit of 25 Dec 2026, batch C): the landlord PAN
 * rule is on a year's rent (H4) and the hotel form has Amount Paid (M4).
 * The form behaviour is in tests/v148-form-logic.test.js.
 * Runs without WordPress. Run: php tests/php/v148-test.php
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

// H4: the rule, its label and the "When" column of /receipt-requirements/.
$pan = null;
foreach ( rf_receipt_purposes()['hra']['checks'] as $c ) {
	if ( 'x:landlord_pan' === ( $c['field'] ?? '' ) ) {
		$pan = $c;
	}
}
check( array( 'total_over' => 100000, 'per_year' => true ) === $pan['when'], 'the PAN limit is 1,00,000 for the year' );
check( false === strpos( $pan['label'] . $pan['note'], '8,333' ), 'no monthly limit in the PAN check' );
check( 'Rent for the year over ₹1,00,000' === rf_requirement_when_text( $pan, 'hra' ), 'When column: ' . rf_requirement_when_text( $pan, 'hra' ) );
$stamp = end( rf_receipt_purposes()['hra']['checks'] );
check( 'Amount over ₹5,000, paid in cash (on the printed receipt)' === rf_requirement_when_text( $stamp, 'hra' ), 'the revenue stamp row is unchanged' );
$js = rf_receipt_purposes_for_js()['hra']['checks'];
check( in_array( array( 'total_over' => 100000, 'per_year' => true ), array_column( $js, 'when' ), true ), 'the script gets the same rule' );

// M4.
$hotel = rf_get_category_data( 'hotel-receipt' );
check( ! empty( $hotel['form']['paid'] ), 'the hotel form has Amount Paid' );
check( in_array( 'Amount Paid & Balance Due', $hotel['default_fields'], true ), 'the hotel field list names it' );
check( empty( rf_generator_types()['general']['form']['paid'] ), 'the general receipt still has none' );

// N5: the method the script switches to is one of the options.
foreach ( rf_get_category_data( 'refund-receipt' )['form']['extra'] as $f ) {
	if ( 'refund_method' === $f['id'] ) {
		check( in_array( 'Store credit', $f['options'], true ), 'Store credit is a refund method' );
	}
}
// M6: the script recognises an in-kind gift by the option's first word.
foreach ( rf_get_category_data( 'donation-receipt' )['form']['extra'] as $f ) {
	if ( 'gift_type' === $f['id'] ) {
		check( 1 === count( preg_grep( '/^In-kind/', $f['options'] ) ), 'one gift type starts with In-kind' );
	}
}

if ( $failures ) {
	echo "$failures check(s) failed.\n";
	exit( 1 );
}
echo "v148 checks passed\n";
