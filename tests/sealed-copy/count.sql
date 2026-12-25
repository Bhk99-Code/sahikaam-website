-- Read only, counts only, no phone number. How many test-phase leads get messages at the start (catch-up.patch). MySQL.
SELECT COUNT(*) line_hi, SUM(b) bought, SUM(s) stopped, SUM(t) test_no, SUM(b=0 AND s=0 AND t=0 AND e IN ('test','none')) will_get FROM (
 SELECT m.mobile,
  EXISTS(SELECT 1 FROM house_leads l JOIN orders o ON o.id=l.order_id WHERE l.mobile=m.mobile AND o.status='paid') b,
  EXISTS(SELECT 1 FROM wa_stops x WHERE x.who=m.mobile) s,
  (EXISTS(SELECT 1 FROM wa_chats c WHERE c.who=m.mobile) OR EXISTS(SELECT 1 FROM wa_sent w WHERE w.mobile=m.mobile)) t,
  COALESCE((SELECT COALESCE(ended,'open') FROM wa_chain h WHERE h.mobile=m.mobile),'none') e
 FROM (SELECT mobile FROM house_leads WHERE wa_line IS NOT NULL AND lang='hi' AND parent_id IS NULL AND (source IS NULL OR source NOT IN ('again','whatsapp')) GROUP BY mobile) m) z;
