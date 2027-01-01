// What each sample receipt in assets/img/samples/ was filled in with:
// template slug => design, fields (id => value) and items ([ description,
// qty, price ]). Used by tools/make-sample-receipts.js and by
// tests/v150-batch-g.test.js, which checks the figures quoted on the pages.
//
// Every name, number and address is invented and says "Example" or "Sample";
// tax numbers are all zeros. Keep it that way: a sample must never look
// like a real business's receipt.
'use strict';

const common = { 'rf-receipt-number': 'SAMPLE-1001', 'rf-receipt-date': '2027-01-29' };
const sample = ( design, fields, items ) => ( { design, fields: Object.assign( {}, common, fields ), items } );

module.exports = {
	'rent-receipt': sample( 'classic', {
		'rf-receipt-date': '2027-01-01',
		'rf-business-name': 'Example Property Management',
		'rf-client-name': 'Alex Sample',
		'rf-x-property': '1 Example Street, Apt 2',
		'rf-x-period_from': '2027-01-01',
		'rf-x-period_to': '2027-01-31',
		'rf-x-received_by': 'Jo Sample, Property Manager',
		'rf-amount-paid': '1000'
	}, [ [ 'Rent for January 2027', 1, 1200 ] ] ),

	'hotel-receipt': sample( 'modern', {
		'rf-business-name': 'Example Seaside Hotel',
		'rf-client-name': 'Alex Sample',
		'rf-x-room': '204, Double',
		'rf-x-checkin': '2027-01-26',
		'rf-x-checkout': '2027-01-29',
		'rf-x-hotel_address': '10 Example Road',
		'rf-tax-rate': '10',
		'rf-amount-paid': '363'
	}, [ [ 'Double room, 3 nights', 3, 100 ], [ 'Breakfast', 3, 10 ] ] ),

	'restaurant-receipt': sample( 'thermal', {
		'rf-business-name': 'Example Cafe',
		'rf-x-table': '7',
		'rf-x-server': 'Sam',
		'rf-x-time': '13:15',
		'rf-x-restaurant_address': '5 Example Street',
		'rf-tax-rate': '8',
		'rf-tip': '5'
	}, [ [ 'Chicken sandwich', 2, 9.5 ], [ 'Iced latte', 2, 4.25 ] ] ),

	'cash-receipt': sample( 'formal', {
		'rf-business-name': 'Example Trading',
		'rf-client-name': 'Alex Sample',
		'rf-amount-paid': '150'
	}, [ [ 'Advance for order 452', 1, 250 ] ] ),

	'freelance-receipt': sample( 'minimal', {
		'rf-business-name': 'Example Design Studio',
		'rf-client-name': 'Sample Client Ltd',
		'rf-x-project': 'Website redesign',
		'rf-x-invoice_ref': 'SAMPLE-INV-14'
	}, [ [ 'Logo design, milestone 2', 1, 400 ], [ 'Web development (hours)', 12.5, 60 ] ] ),

	'mechanic-receipt': sample( 'bold', {
		'rf-business-name': 'Example Auto Repair',
		'rf-client-name': 'Alex Sample',
		'rf-x-vehicle': 'Sample hatchback, 2019',
		'rf-x-vin': 'SAMPLE-000',
		'rf-x-odometer': '58,200 km',
		'rf-x-warranty': '90 days on parts and labor',
		'rf-tax-rate': '7'
	}, [ [ 'Part: front brake pads', 1, 85 ], [ 'Labor: brake service (hours)', 1.5, 90 ] ] ),

	'cleaning-receipt': sample( 'stripe', {
		'rf-business-name': 'Example Cleaning Co.',
		'rf-client-name': 'Alex Sample',
		'rf-x-service_address': '8 Example Road',
		'rf-x-service_date': '2027-01-29',
		'rf-x-frequency': 'Biweekly',
		'rf-discount': '10'
	}, [ [ 'Deep clean, 3-bedroom house (hours)', 4, 35 ], [ 'Carpet shampoo', 1, 60 ] ] ),

	'donation-receipt': sample( 'formal', {
		'rf-business-name': 'Example Food Bank',
		'rf-client-name': 'Alex Sample',
		'rf-x-ein': '00-0000000',
		'rf-x-status': '501(c)(3) organization'
	}, [ [ 'Cash donation', 1, 300 ] ] ),

	'taxi-receipt': sample( 'compact', {
		'rf-business-name': 'Example City Cabs',
		'rf-client-name': 'Alex Sample',
		'rf-x-vehicle_no': 'SAMPLE-12',
		'rf-x-pickup': 'Airport, Terminal 1',
		'rf-x-dropoff': '45 Example Road',
		'rf-x-trip_time': '2027-01-29T18:40',
		'rf-x-distance': '18 km',
		'rf-tip': '6'
	}, [ [ 'Fare: airport to city', 1, 32.5 ], [ 'Airport surcharge', 1, 4 ] ] ),

	'childcare-receipt': sample( 'classic', {
		'rf-business-name': 'Example Daycare',
		'rf-client-name': 'Alex Sample',
		'rf-x-provider_tax_id': '00-0000000',
		'rf-x-provider_address': '10 Example Lane',
		'rf-x-child': 'Child Sample',
		'rf-x-care_from': '2027-01-25',
		'rf-x-care_to': '2027-01-29'
	}, [ [ 'Full-day care (days)', 5, 48 ], [ 'Meals (days)', 5, 6 ] ] ),

	'hardware-store-receipt': sample( 'thermal', {
		'rf-business-name': 'Example Hardware',
		'rf-x-store_address': '77 Example Street',
		'rf-x-cashier': 'Sam',
		'rf-tax-rate': '7.5'
	}, [ [ 'SKU 10442 Wood screws (box)', 3, 6.49 ], [ 'SKU 20881 Paint roller', 1, 8.99 ] ] ),

	'salon-spa-receipt': sample( 'modern', {
		'rf-business-name': 'Example Hair Studio',
		'rf-client-name': 'Alex Sample',
		'rf-x-stylist': 'Sam',
		'rf-tax-rate': '8',
		'rf-tip': '12'
	}, [ [ 'Haircut and blow-dry', 1, 55 ], [ 'Product: shampoo', 1, 18 ] ] ),

	'construction-receipt': sample( 'bold', {
		'rf-business-name': 'Example Builders',
		'rf-client-name': 'Alex Sample',
		'rf-x-project_address': 'Plot 14, Example Avenue',
		'rf-x-phase': 'Phase 2 of 4: structure',
		'rf-x-contract_ref': 'SAMPLE-CT-07',
		'rf-amount-paid': '5000'
	}, [ [ 'Materials: cement and steel', 1, 4200 ], [ 'Labor: foundation work', 1, 3300 ] ] ),

	'hra-rent-receipt': sample( 'classic', {
		'rf-receipt-date': '2027-01-01',
		'rf-business-name': 'Landlord Sample',
		'rf-client-name': 'Tenant Sample',
		'rf-x-property': 'Flat 1, Example Towers, Pune',
		'rf-x-rent_month': '2027-01',
		'rf-x-landlord_pan': 'AAAAA0000A',
		'rf-x-landlord_address': '1 Example Road, Pune'
	}, [ [ 'House rent for January 2027', 1, 18000 ] ] ),

	'payment-receipt': sample( 'stripe', {
		'rf-business-name': 'Example Services',
		'rf-client-name': 'Sample Client Ltd',
		'rf-x-txn_ref': 'SAMPLE-REF-88',
		'rf-x-business_address': '40 Example Street',
		'rf-x-invoice_ref': 'SAMPLE-INV-31',
		'rf-amount-paid': '600'
	}, [ [ 'Payment for invoice 31', 1, 850 ] ] ),

	'deposit-receipt': sample( 'minimal', {
		'rf-business-name': 'Example Property Management',
		'rf-client-name': 'Alex Sample',
		'rf-x-deposit_type': 'Security deposit (refundable)',
		'rf-x-deposit_for': '1 Example Street, Apt 2',
		'rf-x-refund_terms': 'Within 30 days of move-out, less damages'
	}, [ [ 'Security deposit', 1, 1200 ] ] ),

	'refund-receipt': sample( 'classic', {
		'rf-business-name': 'Example Electronics',
		'rf-client-name': 'Alex Sample',
		'rf-x-original_ref': 'SAMPLE-0987',
		'rf-x-original_date': '2027-01-18',
		'rf-x-reason': 'Returned goods',
		'rf-x-refund_method': 'Original payment card',
		'rf-tax-rate': '8'
	}, [ [ 'Returned: wireless headphones', 1, 75 ] ] ),

	'missing-receipt-form': sample( 'formal', {
		'rf-business-name': 'Alex Sample',
		'rf-client-name': 'Example Company',
		'rf-x-department': 'Sales',
		'rf-x-vendor': 'Example City Cabs',
		'rf-x-expense_date': '2027-01-22',
		'rf-x-purpose': 'Client meeting',
		'rf-x-reason': 'Receipt lost'
	}, [ [ 'Taxi, airport to client office', 1, 42 ] ] )
};
