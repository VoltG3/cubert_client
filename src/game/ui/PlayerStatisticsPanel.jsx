import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import { apiFetch as fetch } from '../../api/client';
import { STATISTIC_METRICS } from './statisticsMetrics';

const Panel = styled.section`
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: #f2ffff;
`;
const Grid = styled.dl`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 5px 12px;
  margin: 0;
  text-align: left;
  dt { display: flex; align-items: center; gap: 5px; color: #b6c8d1; }
  dd { margin: 0; color: #fff; text-align: left; font-variant-numeric: tabular-nums; }
`;
const Info = styled.button`
  display: inline-grid;
  place-items: center;
  width: 14px;
  height: 14px;
  padding: 0;
  border: 1px solid #00ffff99;
  border-radius: 50%;
  color: #00ffff;
  background: #101a28;
  font: bold 10px/1 monospace;
  cursor: help;
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
`;
const Status = styled.p`
  margin: 0;
  color: ${({ $error }) => $error ? '#ffaaaa' : '#bdc9d2'};
`;
const Refresh = styled.button`
  align-self: flex-start;
  padding: 5px 8px;
  border: 1px solid #00ffff88;
  border-radius: 3px;
  color: #fff;
  background: #101a28;
  font: inherit;
  cursor: pointer;
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
`;
export default function PlayerStatisticsPanel({ active = true }) {
  const [statistics, setStatistics] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!active) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetch('/api/statistics', { cache: 'no-store', signal: controller.signal }).then(async response => {
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error && result.error.message ? result.error.message : 'Statistics are unavailable.');
      return result.data;
    }).then(data => {
      if (!controller.signal.aborted) setStatistics(data);
    }).catch(requestError => {
      if (!controller.signal.aborted) setError(requestError.message || 'Statistics are unavailable.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [active, retry]);

  return (
    <Panel aria-label="Player statistics">
      {loading && !statistics && <Status role="status">Loading statistics…</Status>}
      {error && <Status role="alert" $error>{error}</Status>}
      {statistics && (
        <Grid>
          {STATISTIC_METRICS.map(metric => <React.Fragment key={metric.label}><dt>{metric.label}<Info type="button" title={metric.description} aria-label={`${metric.label}: ${metric.description}`}>i</Info></dt><dd>{metric.value(statistics)}</dd></React.Fragment>)}
        </Grid>
      )}
      {!loading && !error && !statistics && <Status role="status">No player statistics are available yet.</Status>}
      <Refresh type="button" onClick={() => setRetry(value => value + 1)} disabled={loading}>Refresh statistics</Refresh>
      <Status>Totals use events confirmed by the game server.</Status>
    </Panel>
  );
}