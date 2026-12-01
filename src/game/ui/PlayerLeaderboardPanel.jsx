import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import { apiFetch as fetch } from '../../api/client';
import { amount, STATISTIC_METRICS } from './statisticsMetrics';

const Leaderboard = styled.section`
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: #f2ffff;
  text-align: left;
`;
const SortRow = styled.label`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
`;
const SortSelect = styled.select`
  min-width: 0;
  max-width: 100%;
  padding: 6px;
  border: 1px solid #00ffff88;
  border-radius: 3px;
  color: #fff;
  background: #101a28;
  font: inherit;
  &:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
`;
const TableWrap = styled.div`overflow: auto;`;
const Table = styled.table`
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
  th, td { box-sizing: border-box; padding: 6px 8px; border-bottom: 1px solid #00ffff33; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  thead th { position: sticky; top: 0; color: #00ffff; background: #08111d; }
  tbody th { color: #f2ffff; font-weight: normal; }
`;
const PlayerName = styled.th`
  color: ${({ $current }) => $current ? '#ffd35a' : '#f2ffff'} !important;
  font-weight: ${({ $current }) => $current ? 'bold' : 'normal'} !important;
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
  &:disabled { opacity: .5; cursor: wait; }
`;
const RANKING_METRICS = STATISTIC_METRICS.flatMap(metric => metric.key === 'frags'
  ? [
    { key: 'frags', label: 'Frags', value: stats => amount(stats.frags) },
    { key: 'deaths', label: 'Deaths', value: stats => amount(stats.deaths) }
  ]
  : [metric]);

export default function PlayerLeaderboardPanel({ active = true, userId }) {
  const [players, setPlayers] = useState([]);
  const [sortBy, setSortBy] = useState('totalRunDistanceM');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const metric = RANKING_METRICS.find(item => item.key === sortBy) || RANKING_METRICS[0];
  const rankedPlayers = players.slice().sort((first, second) => {
    const difference = (Number(second[metric.key]) || 0) - (Number(first[metric.key]) || 0);
    return difference || String(first.displayName).localeCompare(String(second.displayName));
  });

  useEffect(() => {
    if (!active) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetch('/api/statistics/leaderboard', { cache: 'no-store', signal: controller.signal }).then(async response => {
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error && result.error.message ? result.error.message : 'Player rankings are unavailable.');
      return result.data;
    }).then(data => {
      if (!controller.signal.aborted) setPlayers(Array.isArray(data)
        ? data.filter(player => player && player.userId !== undefined && typeof player.displayName === 'string')
        : []);
    }).catch(requestError => {
      if (!controller.signal.aborted) setError(requestError.message || 'Player rankings are unavailable.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [active, retry]);

  return (
    <Leaderboard aria-label="Player rankings">
      <SortRow>
        Rank players by
        <SortSelect aria-label="Rank players by" value={sortBy} onChange={event => setSortBy(event.target.value)}>
          {RANKING_METRICS.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
        </SortSelect>
      </SortRow>
      {loading && !players.length && <Status role="status">Loading player rankings…</Status>}
      {error && <Status role="alert" $error>{error}</Status>}
      {!loading && !error && !players.length && <Status role="status">No registered players are available.</Status>}
      {players.length > 0 && <TableWrap>
        <Table aria-label="Player rankings">
          <colgroup><col style={{ width: '56px' }} /><col style={{ width: '40%' }} /><col /></colgroup>
          <thead><tr><th scope="col">Place</th><th scope="col">Player</th><th scope="col">{metric.label}</th></tr></thead>
          <tbody>{rankedPlayers.map((player, index) => <tr key={player.userId}>
            <td>{index + 1}</td>
            <PlayerName scope="row" $current={userId !== undefined && String(player.userId) === String(userId)}>{player.displayName}</PlayerName>
            <td>{metric.value(player)}</td>
          </tr>)}</tbody>
        </Table>
      </TableWrap>}
      <Refresh type="button" onClick={() => setRetry(value => value + 1)} disabled={loading}>Refresh ranking</Refresh>
      <Status>Rankings include all registered accounts; metrics use server-recorded totals.</Status>
    </Leaderboard>
  );
}