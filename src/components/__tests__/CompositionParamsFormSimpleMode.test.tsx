import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { CompositionParamsForm } from '../CompositionParamsForm';

it('shows only player mode in simple mode without inventing composition params', () => {
  const onChange = jest.fn();
  render(<CompositionParamsForm value={{}} onChange={onChange} uiMode="simple" showPlayerMode />);
  expect(screen.getByText('演奏模式')).toBeInTheDocument();
  expect(screen.queryByText('曲風')).not.toBeInTheDocument();
  expect(screen.queryByText(/BPM/)).not.toBeInTheDocument();
  expect(screen.queryByText('調性')).not.toBeInTheDocument();
  expect(screen.queryByText('旋律重新對應')).not.toBeInTheDocument();
  expect(screen.queryByText('樂譜資訊')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /雙人模式/ }));
  expect(onChange).toHaveBeenCalledWith({ playerMode: 'dual' });
});
