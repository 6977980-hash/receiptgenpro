<?php
/**
 * Theme 1.4.6 (verified audit of 25 Dec 2026, batch A): the widget credit
 * link, the homepage step, and the donation, salon and HRA page patches,
 * which apply once to the live text of 25 Dec (tests/php/fixtures/v146/)
 * and leave edited text alone. Runs without WordPress.
 * Run: php tests/php/v146-test.php
 */

define( 'ABSPATH', __DIR__ . '/' );
define( 'RF_BRAND_NAME', 'ReceiptGenPro' );
define( 'RF_SUPPORT_EMAIL', 'support@example.com' );

function add_action() {}
function add_filter() {}
function date_i18n( $format ) {
	return gmdate( $format );
}
function home_url( $path = '' ) {
	return 'https://example.com' . $path;
}
function esc_url( $url ) {
	return $url;
}
function esc_html( $text ) {
	return htmlspecialchars( $text, ENT_QUOTES );
}
function esc_attr( $text ) {
	return htmlspecialchars( $text, ENT_QUOTES );
}
function wp_parse_url( $url, $part = -1 ) {
	return parse_url( $url, $part );
}
function wp_json_encode( $value, $flags = 0 ) {
	return json_encode( $value, $flags );
}
function wp_parse_args( $a, $d ) {
	return array_merge( $d, (array) $a );
}

$theme = dirname( __DIR__, 2 ) . '/wp-content/themes/receiptgenpro';
foreach ( array( 'content-patches', 'category-data', 'feature-pages' ) as $file ) {
	require $theme . '/inc/' . $file . '.php';
}

$failures = 0;
function check( $ok, $message ) {
	global $failures;
	if ( ! $ok ) {
		$failures++;
		echo "FAIL: $message\n";
	}
}

// H1: one brand-named nofollow link for every template, and PHP and JS agree.
$templates = rf_embed_templates();
check( count( $templates ) >= 19, count( $templates ) . ' embed templates' );
$options = array();
foreach ( $templates as $slug => $label ) {
	$page      = home_url( 'receipt' === $slug ? '/' : "/$slug/" );
	$code      = rf_widget_code( $slug );
	$options[] = array(
		'embedBase' => home_url( '/embed/' ),
		'site'      => home_url( '/' ),
		'brand'     => RF_BRAND_NAME,
		'slug'      => $slug,
		'label'     => $label,
		'page'      => $page,
		'height'    => 1600,
	);
	check( 1 === substr_count( $code, '<a ' ), "$slug: one link" );
	check( false !== strpos( $code, 'Receipt tool by <a href="' . $page . '" rel="nofollow">ReceiptGenPro</a>' ), "$slug: brand link with nofollow" );
	check( false !== strpos( $code, 'rgpHeight' ), "$slug: auto-height script" );
}
$js = shell_exec( 'node -e ' . escapeshellarg( 'const b=require(' . json_encode( $theme . '/assets/js/widget-builder.js' ) . ').buildCode;process.stdout.write(JSON.stringify(' . json_encode( $options ) . '.map(b)))' ) );
if ( null !== $js && '' !== $js ) {
	check( array_map( 'rf_widget_code', array_keys( $templates ) ) === json_decode( $js, true ), 'PHP and JS build the same embed code' );
}
$widget = file_get_contents( $theme . '/page-receipt-widget.php' );
check( false !== strpos( $widget, 'rf_widget_code( $rf_default )' ), 'the widget page prints rf_widget_code()' );
check( false !== strpos( $widget, '<code>rel="nofollow"</code>' ), 'the widget rules mention nofollow' );

// M5: the general receipt has no Amount Paid field, so no balance promise.
$front = file_get_contents( $theme . '/front-page.php' );
check( false !== strpos( $front, 'the total and tax update live as you type' ), 'homepage step: total and tax' );
check( false === strpos( $front, 'tax and balance' ), 'homepage step: no balance' );
check( ! rf_generator_form( array() )['paid'], 'the general form has no Amount Paid' );

// The fields and labels the new texts name exist.
$salon = rf_get_category_data( 'salon-spa-receipt' )['form'];
check( ! empty( $salon['tip'] ) && 'Stylist / Therapist' === $salon['extra'][0]['label'], 'the salon form has the Tip and Stylist fields' );
$embed = file_get_contents( $theme . '/template-parts/generator-embed.php' );
foreach ( array( 'Tip / Gratuity (amount)', 'Receipts for several months (one PDF)', 'Download all as one PDF' ) as $label ) {
	check( false !== strpos( $embed, $label ), "the form shows \"$label\"" );
}

// H2a, M3, N8: the page patches.
function rf_test_untexturize( $html ) {
	return str_replace( array( '&#8217;', '&#8216;', '&#8220;', '&#8221;' ), array( "'", "'", '"', '"' ), $html );
}
$gone = array(
	'donation-receipt'  => array( 'fully deductible' ),
	'how-to-create-a-donation-receipt-for-nonprofits' => array( 'fully deductible' ),
	'salon-spa-receipt' => array( 'notes field', 'as its own line, then', 'own item line' ),
	'hra-rent-receipt'  => array( 'download one receipt per month' ),
);
$here = array(
	'donation-receipt'  => array( 'your organization is qualified', 'above 0.5% of their adjusted gross income', 'up to $1,000 of cash gifts, or $2,000', 'irs.gov/taxtopics/tc506', 'Other countries have their own rules' ),
	'how-to-create-a-donation-receipt-for-nonprofits' => array( 'the organization is qualified', 'up to $1,000 of cash gifts, or $2,000', "</p>\n<p>This is why a compliant donation receipt" ),
	'salon-spa-receipt' => array( 'Tip / Gratuity field', 'counted twice' ),
	'hra-rent-receipt'  => array( 'up to 12, such as April to March', 'must match rent you actually paid' ),
);
$patches = rf_v146_patches();
check( array_keys( $gone ) === array_keys( $patches ), 'the 1.4.6 patch list' );
foreach ( $patches as $slug => $page ) {
	$fixture = file_get_contents( __DIR__ . "/fixtures/v146/$slug.html" );
	foreach ( array( 'curly' => $fixture, 'straight' => rf_test_untexturize( $fixture ) ) as $kind => $c ) {
		foreach ( $page['patches'] as $patch ) {
			check( '' !== trim( (string) $patch['unless'] ), "$slug {$patch['label']}: no 'unless'" );
			list( $c, $status ) = rf_fixes_apply_patch( $c, $patch );
			check( 'applied' === $status, "($kind) $slug {$patch['label']}: $status" );
		}
		foreach ( $gone[ $slug ] as $old ) {
			check( false === strpos( $c, $old ), "($kind) $slug: '$old' is gone" );
		}
		foreach ( $here[ $slug ] as $new ) {
			check( 1 === substr_count( $c, $new ), "($kind) $slug: '$new' once" );
		}
		check( substr_count( $c, '<p' ) === substr_count( $c, '</p>' ), "($kind) $slug: paragraphs balance" );
		check( substr_count( $c, '<h3>' ) === substr_count( $fixture, '<h3>' ), "($kind) $slug: the FAQ keeps its questions" );
		$again = $c;
		foreach ( $page['patches'] as $patch ) {
			list( $again ) = rf_fixes_apply_patch( $again, $patch );
		}
		check( $again === $c, "($kind) $slug: a second run changes nothing" );
	}
	// Text the owner has reworded is not touched.
	$edited = str_replace( array( 'fully deductible', 'notes field', 'own line', 'own item line', 'change the Rent Month' ), 'EDITED', $fixture );
	$after  = $edited;
	foreach ( $page['patches'] as $patch ) {
		list( $after ) = rf_fixes_apply_patch( $after, $patch );
	}
	check( $after === $edited, "$slug: edited text is left alone" );
}

// The migration is registered with the other setup tasks.
$setup = file_get_contents( $theme . '/inc/setup-tasks.php' );
foreach ( array( '! rf_migration_v146_done()', 'rf_migrate_v146_content();', "'rf_migration_v146'" ) as $needle ) {
	check( false !== strpos( $setup, $needle ), "setup-tasks.php has $needle" );
}

if ( $failures ) {
	echo "$failures failure(s)\n";
	exit( 1 );
}
echo "v146 checks passed\n";
