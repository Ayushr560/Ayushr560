-- of the households sent a campaign, how many used a coupon from it
SELECT
    d.campaign_type,
    COUNT(DISTINCT d.campaign_id) AS campaigns,
    COUNT(*) AS households_sent,
    COUNT(r.household_id) AS households_used,
    ROUND(100.0 * COUNT(r.household_id) / COUNT(*), 1) AS used_pct
FROM campaigns c
JOIN campaign_descriptions d ON d.campaign_id = c.campaign_id
LEFT JOIN (
    SELECT DISTINCT household_id, campaign_id FROM coupon_redemptions
) r ON r.household_id = c.household_id AND r.campaign_id = c.campaign_id
GROUP BY d.campaign_type
ORDER BY used_pct DESC;
