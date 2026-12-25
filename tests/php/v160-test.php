<?php
/**
 * Theme 1.6.0: the privacy and cookie policies and About Us name the
 * receipt register's storage key. The patches apply once to the live page
 * text of 25 Dec (tests/php/fixtures/v160/). Runs without WordPress.
 * Run: php tests/php/v160-test.php
 */

define( 'ABSPATH', __DIR__ . '/' );

function add_action() {}
function add_filter() {}
function date_i18n( $format ) {
	return gmdate( $format );
}

$theme = dirname( __DIR__, 2 ) . '/wp-content/themes/receiptgenpro';
require $theme . '/inc/content-patches.php';

$failures = 0;
function check( $ok, $message ) {
	global $failures;
	if ( ! $ok ) {
		$failures++;
		echo "FAIL: $message\n";
	}
}
function rf_test_untexturize( $html ) {
	return str_replace( array( '&#8217;', '&#8216;', '&#8220;', '&#8221;' ), array( "'", "'", '"', '"' ), $html );
}

$patches = rf_v160_patches( 'December 26, 2026' );
check( array( 'privacy-policy', 'cookie-policy', 'about-us' ) === array_keys( $patches ), 'the patch list has both policies and About Us' );
foreach ( $patches as $slug => $page ) {
	$fixture = file_get_contents( __DIR__ . "/fixtures/v160/$slug.html" );
	$item    = 'about-us' === $slug ? rf_v160_about_register_item() : rf_v160_storage_item();
	foreach ( array( 'curly' => $fixture, 'straight' => rf_test_untexturize( $fixture ) ) as $kind => $c ) {
		foreach ( $page['patches'] as $patch ) {
			list( $c, $status ) = rf_fixes_apply_patch( $c, $patch );
			check( 'applied' === $status, "($kind) $slug {$patch['label']}: $status" );
		}
		check( 1 === substr_count( $c, $item ), "($kind) $slug: the new item is there once" );
		check( substr_count( $c, '<li>' ) === substr_count( $fixture, '<li>' ) + 1, "($kind) $slug: one more list item" );
		if ( 'about-us' !== $slug ) {
			check( false !== strpos( $c, 'Last updated: December 26, 2026.' ), "($kind) $slug: date" );
		}
		$again = $c;
		foreach ( $page['patches'] as $patch ) {
			list( $again ) = rf_fixes_apply_patch( $again, $patch );
		}
		check( $again === $c, "($kind) $slug: a second run changes nothing" );
	}
}

// The policy text names the key, the box and the button the generator has.
$embed = file_get_contents( $theme . '/template-parts/generator-embed.php' );
$js    = file_get_contents( $theme . '/assets/js/receipt-generator.js' );
check( false !== strpos( $js, "'rgp-receipt-register'" ), 'the script uses the key' );
foreach ( array( 'Keep a list of the receipts I download on this device', 'Delete the list' ) as $label ) {
	check( false !== strpos( $embed, $label ) && false !== strpos( rf_v160_storage_item(), '"' . $label . '"' ), "'$label' is the same in the form and the policy" );
}

// The migration is registered with the other setup tasks.
$setup = file_get_contents( $theme . '/inc/setup-tasks.php' );
foreach ( array( '! rf_migration_v160_done()', 'rf_migrate_v160_content();', "'rf_migration_v160'" ) as $needle ) {
	check( false !== strpos( $setup, $needle ), "setup-tasks.php has $needle" );
}

if ( $failures ) {
	echo "$failures failure(s)\n";
	exit( 1 );
}
echo "v160 checks passed\n";
