<?php
/**
 * ReceiptGenPro — when a page's theme text last changed (v1.4.10)
 *
 * Much of the site's text lives in the theme (rent-laws.php,
 * category-data.php, search-opportunities.php, the page templates), so a
 * theme update can change a page while its WordPress "modified" date
 * stays where it was. The sitemap's lastmod, the schema's dateModified and
 * the "Updated" date on guides use the later of the two (verified audit of
 * 25 Dec, N9).
 *
 * WHEN TO CHANGE A DATE: only when the text or form fields a visitor sees
 * on that page changed, and only for that page. Never move every page for
 * a release, a style or script change, or a new SEO title; Google ignores
 * lastmod on a site where it isn't accurate. tests/php/v1410-test.php
 * fails when a page's text changed and its date here did not.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Page path ('' is the homepage) => date (UTC) its theme text last changed.
 * A page that is not listed keeps its WordPress date.
 */
function rf_content_dates() {
	return array(
		''                           => '2026-12-25', // 1.6.1: Nonprofits text
		'receipt-templates'          => '2026-12-25', // 1.6.2: refund receipt card
		'receipt-requirements'       => '2026-12-25', // 1.4.8: HRA PAN rule
		'verify-receipt'             => '2026-10-20', // 1.3.1: what a code proves
		'receipt-generator-widget'   => '2026-12-25', // 1.4.6: credit link
		'methodology'                => '2026-12-25', // 1.5.0: new

		'rent-receipt'               => '2027-01-01', // 1.6.5: January sample receipt
		'hotel-receipt'              => '2026-12-25',
		'restaurant-receipt'         => '2026-12-25',
		'cash-receipt'               => '2026-12-25',
		'freelance-receipt'          => '2026-12-25',
		'mechanic-receipt'           => '2026-12-25',
		'cleaning-receipt'           => '2026-12-25',
		'donation-receipt'           => '2026-12-25',
		'taxi-receipt'               => '2026-12-25',
		'childcare-receipt'          => '2026-12-25',
		'hardware-store-receipt'     => '2026-12-25',
		'salon-spa-receipt'          => '2026-12-25',
		'construction-receipt'       => '2026-12-25',
		'hra-rent-receipt'           => '2026-12-25',
		'payment-receipt'            => '2026-12-25',
		'deposit-receipt'            => '2026-12-25',
		'refund-receipt'             => '2026-12-25',
		'missing-receipt-form'       => '2026-12-25',

		'rent-receipt-laws'          => '2026-11-22', // 1.4.5: Louisiana
		'rent-receipt-laws/new-york' => '2026-11-22', // 1.4.5: lease copy
		'rent-receipt-laws/virginia' => rf_is_2027() ? '2027-01-01' : '2026-11-22', // 1.6.3: escrow text switches on 1 Jan 2027

		'vat-receipts-in-the-uk'     => '2026-11-01', // 1.4.4: direct answer
		'what-is-a-vat-receipt'      => '2026-11-01', // 1.4.4: FAQs
	);
}

/** Timestamp of a post's last change: its own, or its theme text's if later. */
function rf_modified_time( $post = null ) {
	$post = get_post( $post );
	if ( ! $post ) {
		return 0;
	}
	$path  = (int) get_option( 'page_on_front' ) === (int) $post->ID ? '' : trim( (string) get_page_uri( $post ), '/' );
	$dates = rf_content_dates();
	$saved = (int) strtotime( $post->post_modified_gmt . ' UTC' );
	return isset( $dates[ $path ] ) ? max( $saved, (int) strtotime( $dates[ $path ] . ' UTC' ) ) : $saved;
}

/** Like get_the_modified_date(), with the theme text's date. */
function rf_modified_date( $format = '', $post = null ) {
	return wp_date( $format ? $format : get_option( 'date_format' ), rf_modified_time( $post ) );
}

function rf_sitemap_lastmod( $entry, $post ) {
	$time = rf_modified_time( $post );
	if ( $time ) {
		$entry['lastmod'] = wp_date( DATE_W3C, $time );
	}
	return $entry;
}
add_filter( 'wp_sitemaps_posts_entry', 'rf_sitemap_lastmod', 10, 2 );
