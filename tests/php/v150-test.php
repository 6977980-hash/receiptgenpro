<?php
/**
 * Theme 1.5.0 (verified audit of 25 Dec, batch G): a sample receipt for
 * every template page, and the methodology page. Runs without WordPress.
 * Run: php tests/php/v150-test.php
 */

define( 'ABSPATH', __DIR__ . '/' );
define( 'RF_BRAND_NAME', 'ReceiptGenPro' );
$theme = dirname( __DIR__, 2 ) . '/wp-content/themes/receiptgenpro';

function add_action() {}
function add_filter() {}
function remove_action() {}
function date_i18n( $format ) {
	return gmdate( $format );
}
function home_url( $path = '' ) {
	return 'https://example.com' . $path;
}
function get_template_directory_uri() {
	return 'https://example.com/theme';
}
function rf_asset_ver() {
	return '1';
}
function esc_html( $s ) {
	return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' );
}
function esc_attr( $s ) {
	return esc_html( $s );
}
function esc_url( $s ) {
	return esc_html( $s );
}
foreach ( array( 'category-data', 'sample-receipts', 'feature-pages' ) as $file ) {
	require $theme . '/inc/' . $file . '.php';
}

$failures = 0;
function check( $ok, $label ) {
	global $failures;
	if ( ! $ok ) {
		$failures++;
		echo "FAIL: $label\n";
	}
}

// ---- Samples -------------------------------------------------------------------

$samples = rf_sample_receipts();
check( array_keys( rf_receipt_categories() ) == array_keys( $samples ), 'every template has a sample, and only templates' );
foreach ( $samples as $slug => $s ) {
	$file = "$theme/assets/img/samples/$slug.webp";
	$size = is_file( $file ) ? getimagesize( $file ) : false;
	check( $size && $size[0] === $s[1] && $size[1] === $s[2], "$slug: the picture exists with the listed size" );
	check( $size && filesize( $file ) < 90000, "$slug: the picture is under 90 KB" );
	$html = rf_sample_receipt_html( $slug );
	check( false !== strpos( $html, 'loading="lazy"' ) && false !== strpos( $html, "samples/$slug.webp?ver=1" ), "$slug: lazy picture" );
	check( 1 === preg_match( '/alt="Sample [^"]+ SAMPLE across it"/', $html ), "$slug: the alt text says it is a sample" );
	check( false !== strpos( $html, 'invented details' ), "$slug: the caption says the details are invented" );
}
check( '' === rf_sample_receipt_html( 'no-such-page' ), 'no sample for another page' );
check( count( glob( "$theme/assets/img/samples/*" ) ) === count( $samples ), 'no unused pictures' );
check( 1 === substr_count( file_get_contents( "$theme/page-receipt-category.php" ), 'rf_sample_receipt_html(' ), 'the template prints the sample' );

// ---- Methodology page ------------------------------------------------------------

$page = rf_feature_page( 'methodology' );
check( $page && is_file( "$theme/{$page['template']}" ), '/methodology/ has a template file' );
foreach ( array( 'footer.php', 'page-receipt-templates.php', 'inc/seo-fixes.php', 'template-parts/generator-embed.php' ) as $file ) {
	check( false !== strpos( file_get_contents( "$theme/$file" ), "'/methodology/'" ), "$file links to it" );
}

if ( $failures ) {
	exit( 1 );
}
echo 'OK: ' . count( $samples ) . " sample receipts and the methodology page\n";
