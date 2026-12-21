import type { Analyzer } from '../types';

// Any positive hit on a reputable threat feed is critical
const threats: Analyzer = (d) => {
  const out: ReturnType<Analyzer> = [];
  if (d.safeBrowsing?.unsafe) {
    out.push({
      severity: 'critical',
      title: 'Listed by Google Safe Browsing',
      detail: 'Site flagged for malware, phishing or unwanted software',
    });
  }
  if (Array.isArray(d.urlHaus?.urls) && d.urlHaus.urls.length) {
    out.push({ severity: 'critical', title: 'Listed on URLhaus malware feed' });
  }
  const phish = d.phishTank?.url0;
  const inDb = phish?.in_database === 'true' || phish?.in_database === true;
  const valid = phish?.valid === 'true' || phish?.valid === true;
  if (inDb && valid) {
    out.push({ severity: 'critical', title: 'Listed on PhishTank' });
  }
  if (d.cloudmersive?.CleanResult === false) {
    out.push({ severity: 'critical', title: 'Cloudmersive flagged this site as unsafe' });
  }
  if (d.netApi?.listed_now === true) {
    out.push({
      severity: 'critical',
      title: 'Listed in the NetAPI compromised feed',
      detail: `Matched as ${d.netApi.matched_value}, listed since ${d.netApi.first_seen}`,
    });
  } else if (d.netApi?.listed_ever === true) {
    out.push({
      severity: 'info',
      title: 'Previously listed in the NetAPI compromised feed',
      detail: `Last seen ${d.netApi.last_seen}`,
    });
  }
  if (!out.length) {
    // A clean pass is only honest if every feed actually ran; sources that
    // errored or were skipped (e.g. no API key configured) never checked
    const feeds: Array<[string, any]> = [
      ['Google Safe Browsing', d.safeBrowsing],
      ['URLhaus', d.urlHaus],
      ['PhishTank', d.phishTank],
      ['Cloudmersive', d.cloudmersive],
      ['NetAPI', d.netApi],
    ];
    const unchecked = feeds
      .filter(([, source]) => source?.error || source?.skipped)
      .map(([name]) => name);
    if (unchecked.length) {
      out.push({
        severity: 'info',
        title: 'Some threat feeds could not be checked',
        detail: `No matches on the feeds that ran, but ${unchecked.join(', ')} returned no data`,
      });
    } else {
      out.push({ severity: 'pass', title: 'No threat feed matches' });
    }
  }
  return out;
};

export default threats;
