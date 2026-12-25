<?php
/**
 * Template Name: Methodology
 *
 * /methodology/ (v1.5.0): how the generator rounds, in which order it
 * applies discount, taxes and tip, and its limits. It describes
 * lineCents(), calcTotals() and the MAX_* limits in
 * assets/js/receipt-generator.js; tests/v150-batch-g.test.js works out the
 * examples below with those functions, so change both together.
 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

get_header();
?>

<article id="rf-main-content" class="rf-tool-page">

	<section class="rf-category-hero">
		<div class="rf-container rf-category-hero-inner">
			<span class="rf-category-icon" aria-hidden="true">🧮</span>
			<h1>How Your Receipt Is Calculated</h1>
			<p class="rf-hero-sub rf-direct-answer">
				Each line is rounded to the cent first. Then the discount comes off the subtotal, taxes are charged on what is left,
				and the tip is added last. The same rules apply to every receipt type and every download format.
			</p>
		</div>
	</section>

	<div class="rf-container rf-narrow">
		<section class="rf-section">
			<h2>The Order of the Calculation</h2>
			<ol>
				<li><strong>Line total:</strong> quantity × unit price, rounded.</li>
				<li><strong>Subtotal:</strong> the rounded line totals added up.</li>
				<li><strong>Discount:</strong> a percentage of the subtotal or a fixed amount. It is never more than the subtotal.</li>
				<li><strong>Taxes:</strong> each tax is charged on the subtotal after the discount. A second tax is not charged on top of the first.</li>
				<li><strong>Tip:</strong> added after tax. It is not taxed or discounted.</li>
				<li><strong>Total,</strong> then the balance due, or the change or credit if more was paid. This line appears on receipts with an Amount Paid field.</li>
			</ol>

			<h3>Example: 10% discount and two taxes</h3>
			<div class="rf-table-wrap">
				<table class="rf-compare-table" id="rf-example-added">
					<thead><tr><th>Step</th><th>How</th><th>Amount</th></tr></thead>
					<tbody>
						<tr><td>Subtotal</td><td>3 × $19.99</td><td>$59.97</td></tr>
						<tr><td>Discount</td><td>10% of $59.97</td><td>-$6.00</td></tr>
						<tr><td>First tax</td><td>7.5% of $53.97</td><td>$4.05</td></tr>
						<tr><td>Second tax</td><td>5% of $53.97</td><td>$2.70</td></tr>
						<tr><td><strong>Total</strong></td><td>$53.97 + $4.05 + $2.70</td><td><strong>$60.72</strong></td></tr>
					</tbody>
				</table>
			</div>
		</section>

		<section class="rf-section">
			<h2>Prices That Already Include Tax</h2>
			<p>With "Prices include tax" ticked, nothing is added to the total. The tax is worked out of the discounted amount: amount × tax rate ÷ (100 + all tax rates).</p>
			<div class="rf-table-wrap">
				<table class="rf-compare-table" id="rf-example-included">
					<thead><tr><th>The same receipt, tax included</th><th>How</th><th>Amount</th></tr></thead>
					<tbody>
						<tr><td><strong>Total</strong></td><td>$59.97 - $6.00</td><td><strong>$53.97</strong></td></tr>
						<tr><td>Includes first tax</td><td>$53.97 × 7.5 ÷ 112.5</td><td>$3.60</td></tr>
						<tr><td>Includes second tax</td><td>$53.97 × 5 ÷ 112.5</td><td>$2.40</td></tr>
					</tbody>
				</table>
			</div>
		</section>

		<section class="rf-section">
			<h2>Rounding</h2>
			<ul>
				<li>Every amount is rounded to the currency's smallest unit, and half a unit rounds up. The unit price is rounded before it is multiplied.</li>
				<li>Quantities are not rounded, so 1.5 hours or 0.25 kg work.</li>
				<li>Most currencies have 2 decimals. Japanese yen have none and Kuwaiti dinars have 3. For a currency code you type yourself, you choose 0, 2 or 3.</li>
			</ul>
			<p>Because lines are rounded first, the printed lines always add up to the printed subtotal. Software that rounds only the final total can differ by a cent or two. For example, two lines of 0.5 × $0.01 print as $0.01 each and add up to $0.02, while rounding once at the end would give $0.01.</p>
		</section>

		<section class="rf-section">
			<h2>Limits</h2>
			<ul>
				<li>Negative numbers count as 0. On a refund receipt, enter positive amounts.</li>
				<li>The highest amount is 999,999,999,999.99 and the highest tax or discount rate is 100%. A note under the form says when an entry was changed.</li>
				<li>Donation receipts and missing receipt forms have no tax, discount or tip.</li>
				<li>The HRA form makes up to 12 monthly receipts in one PDF.</li>
				<li>The QR code holds a limited amount of text. On a long receipt it shortens names or leaves out some lines, but it always has the total.</li>
			</ul>
			<p>The generator does the arithmetic. It does not know which tax rate applies to you, whether you must charge tax, or whether a claim will be accepted. Some tax authorities set their own rounding rules, so check yours if a cent matters. For what a receipt must show, see the <a href="<?php echo esc_url( home_url( '/receipt-requirements/' ) ); ?>">receipt requirements</a>.</p>
		</section>

		<section class="rf-section">
			<h2>How We Check It</h2>
			<p>The examples on this page and the totals for discounts, taxes, tips and each kind of currency are tested automatically before a change to the generator goes live. All of it runs in your browser, and what you type is not uploaded.</p>
			<p>Found a total that looks wrong? <a href="<?php echo esc_url( home_url( '/contact-us/' ) ); ?>">Tell us</a> the quantities, prices and rates you entered.</p>
			<p class="rf-cta-row"><a class="rf-btn rf-btn-primary" href="<?php echo esc_url( home_url( '/receipt-templates/' ) ); ?>">Choose a receipt template</a></p>
		</section>
	</div>

</article>

<?php
get_footer();
