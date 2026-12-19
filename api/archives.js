import middleware from './_common/middleware.js';
import { httpGet } from './_common/http.js';

const convertTimestampToDate = (timestamp) => {
  const [year, month, day, hour, minute, second] = [
    timestamp.slice(0, 4),
    timestamp.slice(4, 6) - 1,
    timestamp.slice(6, 8),
    timestamp.slice(8, 10),
    timestamp.slice(10, 12),
    timestamp.slice(12, 14),
  ].map((num) => parseInt(num, 10));

  return new Date(Date.UTC(year, month, day, hour, minute, second));
};

const countPageChanges = (results) => {
  let prevDigest = null;
  return results.reduce((acc, curr) => {
    if (curr[2] !== prevDigest) {
      prevDigest = curr[2];
      return acc + 1;
    }
    return acc;
  }, -1);
};

const getAveragePageSize = (scans) => {
  // Rows can lack a length field; one NaN would poison the whole average
  const sizes = scans.map((scan) => parseInt(scan[3], 10)).filter((size) => !Number.isNaN(size));
  if (!sizes.length) return null;
  const totalSize = sizes.reduce((sum, size) => sum + size, 0);
  return Math.round(totalSize / sizes.length);
};

const getScanFrequency = (firstScan, lastScan, totalScans, changeCount) => {
  const formatToTwoDecimal = (num) => parseFloat(num.toFixed(2));

  const dayFactor = (lastScan - firstScan) / (1000 * 60 * 60 * 24);
  // Rates over a zero-length span (or with zero changes) are undefined, not
  // Infinity: report them as null instead of letting JSON.stringify do it
  const daysBetweenScans = formatToTwoDecimal(dayFactor / totalScans);
  const daysBetweenChanges =
    changeCount > 0 ? formatToTwoDecimal(dayFactor / changeCount) : null;
  const scansPerDay = dayFactor > 0 ? formatToTwoDecimal((totalScans - 1) / dayFactor) : null;
  const changesPerDay = dayFactor > 0 ? formatToTwoDecimal(changeCount / dayFactor) : null;
  return {
    daysBetweenScans,
    daysBetweenChanges,
    scansPerDay,
    changesPerDay,
  };
};

const wayBackHandler = async (url) => {
  // collapse=timestamp:8 returns one row per archived day, slashing payloads
  // (Wikipedia: 25MB/373k rows -> 428KB/6k rows) without losing first/last/change counts
  const cdxUrl =
    `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(url)}` +
    `&output=json&fl=timestamp,statuscode,digest,length&collapse=timestamp:8`;

  try {
    const { data } = await httpGet(cdxUrl);

    if (!data || !Array.isArray(data) || data.length <= 1) {
      return { skipped: 'Site has never before been archived via the Wayback Machine' };
    }

    data.shift();

    const firstScan = convertTimestampToDate(data[0][0]);
    const lastScan = convertTimestampToDate(data[data.length - 1][0]);
    const daysArchived = data.length;
    const changeCount = countPageChanges(data);
    return {
      firstScan,
      lastScan,
      daysArchived,
      changeCount,
      averagePageSize: getAveragePageSize(data),
      scanFrequency: getScanFrequency(firstScan, lastScan, daysArchived, changeCount),
      scanUrl: url,
    };
  } catch (err) {
    return { error: `Error fetching Wayback data: ${err.message}` };
  }
};

export const handler = middleware(wayBackHandler);
export default handler;
