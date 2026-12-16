export const load = ({ params }: { params: { id: string } }) => {
  return {
    taskId: params.id
  };
};
